// The grass's look in one place, for the three things that draw grass: the terrain's grass shader (terrain.ts, where the
// ground classes say grass), the hand-built sites' lawns (heroMaterial.ts, the `lawn` finish) and the blades that stand
// on both (grass.ts). Each takes the patches, the green, the share of the ground that is grass and the gusts from here,
// so a blade has the colour of the ground it grows from and the blades are as dense as the ground is green.
// Coordinates are local map metres (x east, y north): vec2(world.x, -world.z).
import * as THREE from 'three';

/** The medians edited in the editor (Kobina, 10 Nov 2026: "Yes, do it", the median's green strip to follow its
 *  outline): a mask over their rectangle (src/render/grass.ts draws it from their outlines: r 1 where a median's grass
 *  is now, 0 where it was picked and is no longer; g 1 inside either), read by the roads' material on its surfaces and by
 *  the grass field's road stand-ins. Its rectangle: world x, z of its corner and its size (size 0: none edited). */
export const turfMask = { uTurfMask: { value: null as THREE.Texture | null }, uTurfMaskR: { value: new THREE.Vector4() } };
export const TURF_MASK_GLSL = /* glsl */ `
  uniform sampler2D uTurfMask;
  uniform vec4 uTurfMaskR;
  // at world (x, z): 1 an edited median's grass, 0 where one was and no longer is, -1 neither
  float turfMaskAt(vec2 wxz) {
    if (uTurfMaskR.z <= 0.0) return -1.0;
    vec2 tm = (wxz - uTurfMaskR.xy) / uTurfMaskR.zw;
    if (tm.x <= 0.0 || tm.y <= 0.0 || tm.x >= 1.0 || tm.y >= 1.0) return -1.0;
    vec2 mk = texture(uTurfMask, tm).rg;
    return mk.g < 0.5 ? -1.0 : mk.r;
  }`;

/** the wind's direction over the grass (east-north-east, the south-westerly sea breeze's downwind side) */
export const GRASS_WIND = [0.82, 0.57] as const;

export const GRASS_GLSL = /* glsl */ `
  float grsHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float grsNoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(grsHash(i), grsHash(i + vec2(1,0)), u.x), mix(grsHash(i + vec2(0,1)), grsHash(i + vec2(1,1)), u.x), u.y); }
  // patches of a few tens of metres, and smaller ones in them: greener and denser where high
  float grassPatch(vec2 wxz) { return grsNoise(wxz * 0.031) * 0.6 + grsNoise(wxz * 0.19 + 3.1) * 0.4; }
  // lushness from the season's dryness (0 the rains .. 1 harmattan)
  float grassLush(float dry) { return 1.0 - 0.7 * dry; }
  // the grass's colour (linear): straw-olive where the patch is low, deep green where it is high, greener in the rains
  vec3 grassGreen(float pch, float lush) {
    return mix(vec3(0.21, 0.23, 0.085), vec3(0.085, 0.19, 0.04), clamp(smoothstep(0.2, 0.75, pch) * lush + 0.25 * lush, 0.0, 1.0));
  }
  // how much of the ground is grass, from the ground classes' share of grass (g): thinner in the dry season and the low patches
  float grassCover(float g, float pch, float lush) { return g * (0.45 + 0.45 * lush) * (0.7 + 0.3 * smoothstep(0.15, 0.5, pch)); }
  // gusts crossing the grass (0..1): bands of a few tens of metres and smaller, travelling downwind; t in seconds
  float grassGust(vec2 wxz, float t) {
    return grsNoise(wxz * 0.045 + t * vec2(0.42, 0.29)) * 0.65 + grsNoise(wxz * 0.16 + t * vec2(0.9, 0.62)) * 0.35;
  }`;

/**
 * The grass lit as a layer of blades, not as a surface (Quality.grassCanopy; Kobina, 9 Nov 2026: "it only looks like
 * grass when looking at it directly from above, in other views it shows a glossy surface"). three lights a material as a
 * rough flat surface, which throws the sun and the sky back strongest at low angles: on the grass, looking towards a
 * sun 30 degrees up from 5 degrees above the ground, the sun's reflection came to 2.7 times the grass's own colour (18
 * times with the sun 12 degrees up), and the sky's reflection laid a pale film over it at any angle. In a lawn the
 * blades hide and shade each other's sheen. So, where the grass is (grsCanopy, set by each material in main):
 *  - its mirror-like reflection, the sun's and the sky's, is cut to a sixth (grassCanopyLight);
 *  - the sun's light on it goes by the direction it is seen from (grassSunShape: the RPV model of vegetation, Rahman,
 *    Pinty and Verstraete 1993, with a lawn's terms, over the same seen from straight above, so the view from above is
 *    as it was): brighter with the sun behind you and most round the shadow of your eye (the hot spot), darker looking
 *    towards the sun, where the shaded sides of the blades face you;
 *  - seen from low down, more of it is grass and less the ground between the blades (grassSeen);
 *  - level 2: tufts and hollows about 1 and 3 m across, lit from their side, the hollows darker, less so from low
 *    down, where the tufts in front hide them (grassTufts), faded out before they can alias.
 * Arithmetic on the pixel only: no texture, draw, pass or memory. Needs GRASS_GLSL before it. Cost (High, 1080p, a
 * field filling the view): level 1 +0.05 ms, level 2 +0.23 ms (quality.ts grassCanopy).
 */
export const GRASS_TUFT_GLSL = /* glsl */ `
  #define GRS_R1 mat2(0.825, 0.565, -0.565, 0.825)
  #define GRS_R2 mat2(-0.129, 0.992, -0.992, -0.129)
  // gradient noise (about -0.5..0.5) and its gradient, eased to the second derivative (quintic): value noise's plateaus
  // showed as blocks from above. A corner's gradient comes from its hash (no sin or cos)
  vec2 grsGrad(vec2 i) { float h = grsHash(i); return vec2(h, fract(h * 67.31)) * 2.0 - 1.0; }
  vec3 grsNoised(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0), du = 30.0 * f * f * (f * (f - 2.0) + 1.0);
    vec2 ga = grsGrad(i), gb = grsGrad(i + vec2(1.0, 0.0)), gc = grsGrad(i + vec2(0.0, 1.0)), gd = grsGrad(i + vec2(1.0, 1.0));
    float va = dot(ga, f), vb = dot(gb, f - vec2(1.0, 0.0)), vc = dot(gc, f - vec2(0.0, 1.0)), vd = dot(gd, f - vec2(1.0, 1.0));
    float k = va - vb - vc + vd;
    return vec3(va + u.x * (vb - va) + u.y * (vc - va) + u.x * u.y * k,
      ga + u.x * (gb - ga) + u.y * (gc - ga) + u.x * u.y * (ga - gb - gc + gd) + du * (u.yx * k + vec2(vb, vc) - va));
  }
  // the tufts' and mounds' height at p (map metres; about -0.6..0.6), as grassTufts lays them: the blades stand taller
  // on their tops (src/render/grass.ts)
  float grassTuftHeight(vec2 p) { return grsNoised(GRS_R1 * p * 0.3 + 11.0).x * 0.5 + grsNoised(GRS_R2 * p * 0.9 + 37.0).x * 0.75; }`;

export const GRASS_CANOPY_GLSL = /* glsl */ `
  // how much of the pixel is grass (0..1), set in main() before the lights: three's light loop reads it
  float grsCanopy;
  ${GRASS_TUFT_GLSL}
  // the sun on the grass, seen along v, over the same seen from straight above (l: towards the sun; up: the vertical,
  // which the blades stand along whatever the slope; one space for the three). RPV with k 0.9 (the bowl: a little
  // brighter towards the horizon), theta -0.12 (more light scattered back towards the sun) and a hot spot of 0.4: with
  // the sun 40 degrees up, seen from 15 degrees above the ground, 1.3 times with the sun behind, 0.7 towards it
  float grassSunShape(vec3 up, vec3 l, vec3 v) {
    float ms = max(dot(up, l), 0.08), mv = max(dot(up, v), 0.08), cg = dot(l, v);
    float bowl = pow((ms + 1.0) / (mv * (ms + mv)), 0.1);
    float hg = (1.0144 - 0.24 * ms) / (1.0144 - 0.24 * cg);
    hg *= sqrt(hg);
    float g = sqrt(max((1.0 - ms * ms) / (ms * ms) + (1.0 - mv * mv) / (mv * mv) - 2.0 * (cg - ms * mv) / (ms * mv), 0.0));
    float hot = (1.0 + 0.4 / (1.0 + g)) / (1.0 + 0.4 / (1.0 + sqrt(1.0 - ms * ms) / ms));
    return clamp(bowl * hg * hot, 0.5, 1.8);
  }
  // how much of the ground is seen to be grass from mv (the cosine of the view from the vertical), when c of it is from
  // straight above: the gaps between the blades close up towards the horizon (softened from the canopy's 1 / mv)
  float grassSeen(float c, float mv) { return 1.0 - pow(1.0 - clamp(c, 0.0, 1.0), pow(max(mv, 0.1), -0.35)); }
  // tufts and hollows at p (map metres): the height's slope (xy, to take from a tangent normal: n - vec3(xy, 0)) and a
  // shade (z: darker in the hollows). px: a pixel's size there (m), each size of tuft fading out from 12 to 4 pixels a
  // tuft; mv: the view's cosine from the vertical; amp: their height (1: a field's; less for a mown lawn). Each size is
  // turned to its own angle, so no two line up with each other, the roads or the screen
  vec3 grassTufts(vec2 p, float px, float mv, float amp) {
    const mat2 R1 = GRS_R1, R2 = GRS_R2;
    vec3 s = vec3(0.0);
    float k1 = 1.0 - smoothstep(0.08, 0.25, 0.3 * px);     // mounds, ~3 m, 25 cm high
    float k2 = 1.0 - smoothstep(0.08, 0.25, 0.9 * px);     // tufts, ~1 m, 12 cm (finer is the scan's and the blades')
    if (k1 > 0.0) { vec3 n = grsNoised(R1 * p * 0.3 + 11.0); s += vec3((n.yz * R1) * (0.25 * 0.3), n.x * 0.5) * k1; }
    if (k2 > 0.0) { vec3 n = grsNoised(R2 * p * 0.9 + 37.0); s += vec3((n.yz * R2) * (0.12 * 0.9), n.x * 0.75) * k2; }
    return vec3(s.xy * amp, 1.0 + 0.6 * s.z * mix(0.35, 1.0, mv) * min(amp, 1.0));
  }`;

/** where three's lighting meets the grass (grsCanopy): the sun's light on it by the direction it is seen from, and its
 *  mirror-like reflection (sun and sky) cut to a sixth. For a MeshStandardMaterial's fragment shader that has
 *  GRASS_CANOPY_GLSL, and sets grsCanopy before its lights. */
export function grassCanopyLight(fs: string): string {
  const pars = THREE.ShaderChunk.lights_physical_pars_fragment;
  const lambert = 'reflectedLight.directDiffuse += irradiance * BRDF_Lambert( material.diffuseContribution ) * ( 1.0 - F );';
  if (!pars.includes(lambert) || !fs.includes('#include <lights_physical_pars_fragment>') || !fs.includes('#include <lights_physical_fragment>')) {
    throw new Error('grass canopy: three\'s lighting changed');
  }
  return fs
    .replace('#include <lights_physical_pars_fragment>', pars.replace(lambert, `${lambert.slice(0, -1)}
      * (grsCanopy > 0.0 ? mix(1.0, grassSunShape(normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz), directLight.direction, geometryViewDir), grsCanopy) : 1.0);`))
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      if (grsCanopy > 0.0) {
        float grsSpec = 1.0 - 0.83 * grsCanopy;
        material.specularColor *= grsSpec;
        material.specularF90 *= grsSpec;
        material.specularColorBlended = mix(material.specularColor, diffuseColor.rgb, metalnessFactor);
      }`);
}
