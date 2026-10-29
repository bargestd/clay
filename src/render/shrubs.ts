// The shrubs' material (28 Oct 2026; models tools/veg/shrubs.mjs, tables src/veg/shrubs.ts). Every leaf, petal and
// blade is geometry: opaque, two-sided, no texture and no cut-out, so early depth works and nothing is discarded but
// the rung's cross-fade. The colour is made here from what each vertex carries (how far along its leaf, where across
// it, what part it is, the leaf's own variation, how far out in the plant) and a palette row by kind and tone:
// margins, stripes, streaks, mottling, bands, veins, a base tint, dry tips, flowers with a dark eye, florets.
//
// One material draws a kind's near model and its far one: on the near rung the level of detail inside the rung is
// continuous, as the palms' (each leaf has a rank; a shrub shows the share its height on screen calls for, the rest
// shrink onto their midribs, the ones kept widen and never go under `clod.z` pixels across); on the far rung the model
// is drawn whole. Cost (perf-gate): `Quality.shrubPx`, `shrubMax`, `shrubFarPx`, `shrubFarMax`.
import * as THREE from 'three';
import { FRAG_FADE, FRAG_HAZE, FRAG_PARS, UNIT, VERT_END, VERT_PARS, lightsWithSunCapture, type U } from './vegetation';
import { SHRUB_SLOTS } from '../veg/shrubs';

/** the palette lookups and the colour of a fragment, from its part and place on its leaf */
const SHRUB_PARS = /* glsl */ `
  uniform sampler2D uShrubPal;
  uniform vec2 uVegSeason;
  flat varying int vShrRow;
  flat varying float vShrPart;
  flat varying float vShrFar;   // 1 on the far rung: its leaves are a few pixels, their patterns sub-pixel
  varying vec4 vShr;      // exposure, variation, along, across
  varying vec3 vShrP;     // the place in the plant's own model (m at scale 1): the inner mass's painted leaves
  float shrRough = 0.6; float shrThin = 0.0;
  // the inner mass's painted leaf at this pixel: its tilt (applied to the normal), and the cell coordinates' scale
  vec2 shrTilt = vec2(0.0); vec2 shrUv = vec2(0.0); float shrTiltK = 0.0;
  vec3 shrC(int slot) { vec3 c = texelFetch(uShrubPal, ivec2(slot, vShrRow), 0).rgb; return c * c; }
  vec4 shrP(int slot) { return texelFetch(uShrubPal, ivec2(slot, vShrRow), 0); }
  float shrHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float shrNoise(vec2 p) {
    vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(shrHash(i), shrHash(i + vec2(1.0, 0.0)), f.x), mix(shrHash(i + vec2(0.0, 1.0)), shrHash(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  vec3 shrubColour(bool back) {
    float expo = clamp(vShr.x, 0.0, 1.0), vary = vShr.y, along = vShr.z, across = vShr.w;
    int part = int(vShrPart + 0.5);
    float occ = mix(0.36, 1.05, pow(expo, 1.1));
    if (vShrFar > 0.5) {
      // the far model: each part its mean colour, one fetch (the impostor's leaf colour is the leaves' mean, in shade)
      shrRough = 0.7; shrThin = part == 0 || part == 6 || part == 7 ? 0.8 : 0.0;
      vec3 c = part == 2 || part == 4 ? shrC(4) : part == 1 ? shrC(6) : part == 5 ? shrC(7) : shrC(11) * 1.55;
      c *= 0.86 + 0.26 * fract(vary * 3.7);
      return c * (part == 6 ? 0.55 : 1.0) * occ;
    }
    vec4 pa = shrP(8), pb = shrP(9), pc = shrP(10);
    if (part == 1) { // a stem: canes ringed at their nodes, twigs, petioles (some in the accent colour)
      shrRough = 0.82;
      vec3 c = shrC(6);
      if (pc.y > 0.0 && vary > pc.y) c = shrC(5);
      float ring = smoothstep(0.82, 1.0, sin(along * 40.0 + vary * 9.0)) * pc.z * (1.0 - smoothstep(0.3, 0.8, fwidth(along * 40.0)));
      c *= (1.0 - 0.4 * ring) * (0.8 + 0.3 * vary);
      // (the plantain's: green sheaths blotched dark)
      c *= mix(1.0, 0.55, smoothstep(0.62, 0.8, shrNoise(vec2(across * 3.0, along * 14.0) + vary * 11.0)) * pc.z);
      return c * mix(0.55, 1.0, expo);
    }
    if (part == 2) { // a petal or bract: its eye at the middle, fine veins out to the rim, paler at the rim
      shrThin = 0.75; shrRough = 0.5;
      vec3 c = mix(shrC(5), shrC(4), smoothstep(0.1, 0.36, along));
      c *= 0.9 + 0.1 * sin(across * 15.0 + along * 3.0);
      c = mix(c, c * 1.18 + 0.02, smoothstep(0.75, 1.0, along));
      return c * (back ? 0.8 : 1.0) * mix(0.75, 1.05, expo);
    }
    if (part == 3) { // a column or stamens: the eye's colour, its tip dusted yellow
      shrRough = 0.55;
      return mix(shrC(5) * 1.2, vec3(0.85, 0.6, 0.08), smoothstep(0.55, 0.85, along));
    }
    if (part == 4) { // a flower head: four-petalled florets over a low dome
      shrThin = 0.4; shrRough = 0.55;
      vec2 g = vec2(across * 5.0, along * 3.0 + 0.5 * floor(across * 5.0));
      vec2 q = fract(g) - 0.5;
      float a = atan(q.y, q.x), r = length(q) * (0.62 + 0.38 * abs(cos(2.0 * a)));
      float star = 1.0 - smoothstep(0.3, 0.4, r);
      float fw = fwidth(g.x);
      star = mix(star, 0.65, smoothstep(0.3, 0.9, fw));
      return mix(shrC(5) * 0.7, shrC(4), star) * mix(0.72, 1.05, along);
    }
    if (part == 6) { // a crown's inner mass: leaves the size of the plant's own painted on it, deep shade between them
      shrRough = 0.7;
      float sz = max(vary * 0.25, 0.015);
      // (round the sides by arc length and height; over the top, where that would stretch, by plan position)
      vec2 uv = (along < 0.3 ? vShrP.xz * 1.15 : vec2(atan(vShrP.z, vShrP.x) * length(vShrP.xz), vShrP.y * 1.25)) / sz;
      // two layers of painted leaves, offset, so the cells' grid never shows; the nearer wins where both cover
      float best = 0.0, hb = 0.0;
      for (int l = 0; l < 2; l++) {
        vec2 q = uv * (l == 0 ? 1.0 : 1.37) + float(l) * vec2(0.5, 0.31);
        vec2 id = floor(q), f = fract(q) - 0.5;
        float h = shrHash(id + float(l) * 17.0), a = h * 6.2831853;
        vec2 r = mat2(cos(a), -sin(a), sin(a), cos(a)) * (f + (vec2(shrHash(id + 3.1), shrHash(id + 7.7)) - 0.5) * 0.4);
        float lf = 1.0 - smoothstep(0.3, 0.42, length(r * vec2(1.0, 1.8)));
        if (lf > best) { best = lf; hb = h; shrTilt = (vec2(shrHash(id + 11.3), shrHash(id + 5.9)) - 0.5) * 1.4; }
      }
      float far = smoothstep(0.35, 0.9, fwidth(uv.x));
      best = mix(best, 0.7, far);
      shrUv = uv; shrTiltK = best * (1.0 - far);
      vec3 c = mix(shrC(0), shrC(1), step(0.84, hb)) * (0.78 + 0.35 * hb);
      // painted leaves lit as leaves; between them the shade inside the crown
      shrThin = 0.5 * best;
      return mix(c * 0.14, c * 0.92, best) * occ;
    }
    if (part == 5) { // a dry leaf: straw to brown, darker where it is oldest
      shrRough = 0.9;
      return shrC(7) * (0.7 + 0.35 * along) * (0.75 + 0.4 * vary) * occ;
    }
    // a leaf, a leaflet or a grass blade
    shrThin = 1.0;
    vec3 body = shrC(0), body2 = shrC(1);
    float aw = abs(across), fw = fwidth(across), fa = fwidth(along);
    float fine = 1.0 - smoothstep(0.25, 0.6, fw);            // patterns fade out as the leaf goes under a few pixels
    vec3 c = body;
    // whole leaves in the second colour (yellowing, croton's red)
    if (pc.x > 0.0) c = mix(c, body2, smoothstep(1.0 - pc.x - 0.04, 1.0 - pc.x + 0.04, fract(vary * 1.618 + 0.13)));
    // the second colour at the base (a ti leaf's green foot)
    if (pb.w > 0.0) c = mix(c, body2, (1.0 - smoothstep(pb.w * 0.4, pb.w, along)) * 0.85);
    // mottling (copperleaf, croton's spots, a ti leaf's green)
    if (pa.z > 0.0) {
      float n = shrNoise(vec2(across * 2.6 + vary * 13.0, along * 7.0 + vary * 7.0)) * 0.65 + shrNoise(vec2(across * 7.0, along * 19.0) + vary * 5.0) * 0.35;
      c = mix(c, body2, smoothstep(0.52, 0.72, n) * pa.z * mix(0.6, 1.0, fine));
    }
    // transverse bands (the snake plant)
    if (pa.w > 0.0) {
      float b = sin(along * 46.0 + sin(across * 4.0 + vary * 9.0) * 1.7 + vary * 20.0);
      c = mix(c, body2, smoothstep(0.15, 0.75, b) * pa.w * (1.0 - smoothstep(0.3, 0.8, fa * 46.0)));
    }
    // streaks of the margin colour along the leaf (the pink ti, the dracaena's stripes)
    if (pb.z > 0.0) {
      float s = sin(across * 8.5 + vary * 31.0 + along * 1.5) * 0.6 + sin(across * 21.0 + vary * 17.0) * 0.4;
      c = mix(c, shrC(2), smoothstep(0.55, 0.9, s) * pb.z * fine * smoothstep(0.1, 0.35, along));
    }
    // the margin band
    if (pa.x > 0.0) { float e = max(fw, 0.03); c = mix(c, shrC(2), smoothstep(1.0 - pa.x - e, 1.0 - pa.x + e, aw)); }
    // the midrib and lateral veins
    if (pa.y > 0.0) {
      float rib = 1.0 - smoothstep(0.0, max(0.07, fw * 1.5), aw);
      float n = pc.w * 16.0, lat = 0.0;
      if (n > 0.0) lat = smoothstep(0.9, 1.0, sin((along * n - aw * 0.9) * 6.2831853)) * (1.0 - smoothstep(0.2, 0.7, fa * n)) * smoothstep(0.05, 0.2, aw);
      c = mix(c, shrC(3), min(1.0, rib + lat * 0.7) * pa.y * fine);
    }
    // dry tips on some leaves
    if (pb.y > 0.0) c = mix(c, shrC(7), smoothstep(1.0 - pb.y, 1.0 - pb.y * 0.4, along) * step(0.45, fract(vary * 7.31)));
    // leaf to leaf, and the harmattan's dust
    c *= 0.86 + 0.26 * fract(vary * 3.7);
    float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
    c = mix(c, mix(c, vec3(l), 0.25) * vec3(1.22, 1.02, 0.84), uVegSeason.x * 0.75);
    // the underside: paler and greyer
    if (back) c = mix(c, vec3(l) * vec3(1.0, 1.12, 0.92), 0.22) * 1.06;
    shrRough = mix(0.86, 0.32, pb.x);
    return c * occ;
  }`;

/** sun through the thin parts towards the camera, and wrapped onto their backs (the palms' and the leaf cards') */
const SHRUB_LIGHT = /* glsl */ `#include <lights_fragment_end>
  if (shrThin > 0.0) {
    vec3 V = normalize(vViewPosition);
    float thr = pow(clamp(dot(-V, leafSunDir), 0.0, 1.0), 4.0);
    float back = clamp(dot(-normal, leafSunDir), 0.0, 1.0);
    float k = clamp(vShr.x, 0.0, 1.0) * shrThin;
    reflectedLight.directDiffuse += diffuseColor.rgb * leafSun * RECIPROCAL_PI * k * (thr * 1.7 + back * 0.5);
  }`;

/**
 * `clod`: x the reciprocal of the height on screen (px) from which a near shrub shows every leaf, y the least share it
 * keeps, z the least width of a leaf kept (px). `pal`: the palette (src/veg/shrubs.ts shrubPalette).
 */
export function shrubMaterial(common: U, clod: THREE.Vector4, pal: THREE.Texture, key: string): THREE.MeshStandardMaterial {
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.6, side: THREE.DoubleSide });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, common, { uShrubClod: { value: clod }, uShrubPal: { value: pal } });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>${VERT_PARS}
      attribute vec4 aLeaf; attribute vec3 aCard; attribute float aRank;
      uniform vec4 uShrubClod;
      flat varying int vShrRow; flat varying float vShrPart; flat varying float vShrFar; varying vec4 vShr; varying vec3 vShrP;`)
      .replace('#include <beginnormal_vertex>', `vegInstance();
      #include <beginnormal_vertex>
      objectNormal = vegTurn(objectNormal);`)
      .replace('#include <begin_vertex>', `
      vec3 vgp = position * ${UNIT}, cc = aCard * ${UNIT};
      // (the near rung's records carry rung 0: there the leaves come and go by rank; the far model is drawn whole)
      bool shrNear = aInst.w < 4.0 && aRank >= 0.0;
      float k = 1.0, keep = 1.0;
      if (shrNear) {
        keep = clamp(vgPx * uShrubClod.x, uShrubClod.y, 1.0);
        k = 1.0 - smoothstep(keep - 0.03, keep + 0.03, aRank * (1.0 / 32767.0));
      }
      // (a leaf shrunk away, or a shrub not on this rung: nothing more to do for this vertex)
      if (k <= 0.0 || vgGone) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); return; }
      float kb = floor(aLeaf.w * 255.0 + 0.5), part = floor(kb / 32.0);
      vShr = vec4(aLeaf.x * 4.0, aLeaf.y, aLeaf.z, (kb - part * 32.0) / 15.5 - 1.0);
      vShrPart = part; vShrP = vgp; vShrFar = aInst.w < 4.0 ? 0.0 : 1.0;
      vShrRow = max(vgKind, 0) * 8 + int(vgTone + 0.5);
      if (shrNear) {
        // (metres a pixel covers at this shrub, from its height on screen)
        float mpp = uShrubH[max(vgKind, 0)] * vgS / max(vgPx, 1.0);
        float hw = length(vgp - cc) * vgScale.x;
        float wide = max(mix(1.0, inversesqrt(keep), 0.6), uShrubClod.z * mpp / max(2.0 * hw, 1e-3));
        vgp = cc + (vgp - cc) * (k * min(wide, 4.0));
      }
      // leaves and petals shiver, the more the further out along them; the plant bends with the wind, the more the
      // higher (a shrub is short: its sway is its own, larger than a tree's for its size)
      float lh = fract(sin(dot(cc, vec3(12.9898, 78.233, 45.164))) * 43758.5453), t = uVegLod.z;
      if (part != 1.0) vgp += vec3(sin(t * 5.1 + lh * 40.0), 0.5 * cos(t * 4.3 + lh * 31.0), sin(t * 4.6 + lh * 23.0)) * (0.014 * uVegLod.w * vShr.z);
      float ph = vgSeed * 6.2831853 + aInst.x * 0.13 + aInst.z * 0.17;
      vgp.xz += vec2(sin(t * 1.7 + ph + vgp.y * 0.8), cos(t * 1.4 + ph)) * (0.025 * uVegLod.w * vgp.y * vgp.y);
      vec3 transformed = vegPlace(vgp);`)
      .replace('#include <project_vertex>', VERT_END);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>${FRAG_PARS}${SHRUB_PARS}
      uniform float uVegSky;`)
      .replace('#include <clipping_planes_fragment>', FRAG_FADE)
      .replace('#include <map_fragment>', `
        diffuseColor.rgb *= shrubColour(!gl_FrontFacing);`)
      .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\nroughnessFactor = shrRough;')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        if (shrTiltK > 0.0) { // a painted leaf on the inner mass: tilted its own way (the derivative tangent frame of its cells)
          vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition);
          vec2 st0 = dFdx(shrUv), st1 = dFdy(shrUv);
          vec3 q1p = cross(q1, normal), q0p = cross(normal, q0);
          vec3 Tt = q1p * st0.x + q0p * st1.x, Bt = q1p * st0.y + q0p * st1.y;
          float det = max(dot(Tt, Tt), dot(Bt, Bt));
          float sc = det == 0.0 ? 0.0 : inversesqrt(det);
          normal = normalize(normal + (Tt * shrTilt.x + Bt * shrTilt.y) * sc * shrTiltK);
        }`)
      .replace('#include <lights_fragment_begin>', lightsWithSunCapture())
      .replace('#include <lights_fragment_end>', SHRUB_LIGHT)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vec3(0.12, 0.1, 0.05) * clamp(vShr.x, 0.0, 1.0) * shrThin * uVegSky;')
      .replace('#include <fog_fragment>', FRAG_HAZE);
  };
  mat.customProgramCacheKey = () => 'veg-shrub';
  mat.name = key;
  return mat;
}

/** the palette as a texture: SHRUB_SLOTS wide, a row a kind and tone, read texel by texel */
export function shrubPaletteTexture(data: Uint8Array): THREE.DataTexture {
  const t = new THREE.DataTexture(data, SHRUB_SLOTS, data.length / 4 / SHRUB_SLOTS, THREE.RGBAFormat);
  t.magFilter = t.minFilter = THREE.NearestFilter;
  t.needsUpdate = true;
  return t;
}
