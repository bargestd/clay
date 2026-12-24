// The hair painted on the skin (ADR-0012), as his head material paints his mannequin (render/headMaterial.ts): under
// and around the hair, the scalp map's coverage as a tone and as follicles, a beard's or a crop's skin between its
// strands, and the brows drawn hair by hair from their numbers. Here it is a patch on the character's skin (skin.ts):
// the skin's own albedo, mixed toward the hair's where hair grows, rougher and with less of the skin's sheen and
// coat there.
//
// Everything is read where the hair was grown: each render vertex carries its rest place on the hair's head (hm08's
// base mesh in his head space: `aHair`, w 1 on the head), its combing direction and his per-vertex edits, so the paint
// follows the universal topology onto any head as the bound strands do.
//
// His functions (the follicles, the brows) are his shader's own text, taken from his material at load (they are not
// exported as code); the lookups are his scalp map's (scalpMapLookupGlsl).
import * as THREE from 'three';
import { createHeadMaterial } from '../../hair/vendor/render/headMaterial';
import { scalpMapLookupGlsl } from '../../hair/vendor/render/scalpMap';

/** his head material's functions, from `float hash13(` to before `float ggx(` (hash, follicles, the brows and their
 *  uniforms) */
function hisFunctions(): string {
  const f = createHeadMaterial({}).fragmentShader;
  const a = f.indexOf('float hash13('), b = f.indexOf('float ggx(');
  if (a < 0 || b < a || !f.includes('float brows(') || !f.includes('float follicles(')) throw new Error('hair: his head shader has changed (no follicles or brows to take)');
  return f.slice(a, b);
}

/** the paint's own uniforms (the rest are the hair's shared ones: the scalp map, the colour, the dye, the parts') */
export function paintUniforms(): Record<string, THREE.IUniform> {
  return {
    uHairPaint: { value: 0 },
    uBrowA: { value: new THREE.Vector4(0.012, 0.046, 0.0052, 0.0062) },
    uBrowB: { value: new THREE.Vector4(0.0035, 0, 0, 0) },
    uBrowY: { value: 0.0135 },
    uBrowRelax: { value: 0 },
    uBrowUp: { value: 0 },
    // (the override's: the inner edge's slant and roundness, the inner and outer fades; the inner end's height)
    uBrowC: { value: new THREE.Vector4(0, 0, 0, 0) },
    uBrowH: { value: 1 },
    uBrowColor: { value: new THREE.Vector3(0.03, 0.02, 0.015) },
    uStrandsOn: { value: 1 },
    uStandIn: { value: 0 },
    // the hairline's view while it is edited (HairPanel's Hairline tab; his head material's uOverlay), 2 the face's hair's
    uHairOverlay: { value: 0 },
  };
}

const VERT_PARS = 'attribute vec4 aHair;\nattribute vec3 aHairComb;\nattribute vec4 aHairEdit;\nvarying vec4 vHair;\nvarying vec3 vHairComb;\nvarying vec4 vHairEdit;\n';
const VERT_MAIN = '\n\tvHair = aHair; vHairComb = aHairComb; vHairEdit = aHairEdit;';

/** the paint at a pixel: the skin's albedo in, the painted albedo out; hmHair how much hair (0..1) */
const FRAG_MAIN = /* glsl */ `
float hmHair = 0.0;
vec3 hmPaint(vec3 skin) {
  if (uHairPaint < 0.5 || vHair.w < 0.01) return skin;
  vec3 p = vHair.xyz;
  // the rest surface's normal (his head space), for the follicles' plane
  vec3 N0 = normalize(cross(dFdx(p), dFdy(p)) + 1e-9);
  if (dot(N0, p - uScalpCentre) < 0.0) N0 = -N0;
  vec3 comb0 = normalize(vHairComb - N0 * dot(vHairComb, N0) + 1e-5);
  vec4 sm = scalpMap(p);
  // (the map is looked up by direction from its centre: where that direction runs along the skin, down the throat, it
  // reads the skin somewhere else; there the coverage is the vertices', from the same field)
  float graze = smoothstep(0.2, 0.45, abs(dot(N0, normalize(p - uScalpCentre))));
  // (the beard and the moustache, the vertices' parts 1 and 2, are the vertices' alone, their coverage and their
  // length: his map finds the skin by a ray from the centre against the hair's collision field, which on this head
  // fills under the jaw and down the neck, so toward the chin it reads the field somewhere else and holds no beard,
  // and on the jaw's side it holds the beard in a panel with the cube's hard edges)
  float faceHair = smoothstep(0.5, 0.9, vHairEdit.z) * (1.0 - smoothstep(2.1, 2.5, vHairEdit.z));
  graze *= 1.0 - faceHair;
  sm.y = mix(sm.y, vHairEdit.w, faceHair);
  float cover = mix(clamp(vHairEdit.y, 0.0, 1.0), clamp(sm.z, 0.0, 1.0) * scalpEdge(sm.x), graze) * vHair.w;
  float grows = mix(sm.w * scalpEdge(sm.x), clamp(vHairEdit.y, 0.0, 1.0), faceHair);
  float fine = smoothstep(0.7, 1.3, vHairEdit.x);
  float tone = mix(mix(0.55, 0.95, smoothstep(0.8, 1.0, cover)), 0.35, fine);
  tone = mix(tone, 0.97, smoothstep(0.5, 0.7, vHairEdit.x) * (1.0 - fine));
  // (the scalp's shade, the hair's Scalp shade (0 unless set: bare skin under the strands), over the follicles too:
  // his scales the tone alone)
  float hair = clamp((cover * cover * tone
    + follicles(p, N0, comb0, cover, mix(0.00045, 0.0003, fine), vHairEdit.x) * 1.25 * (1.0 - uStrandsOn * smoothstep(0.00002, 0.0001, sm.y))) * uScalpShade, 0.0, 1.0);
  // (his reaches its full tone at 3.5 mm, under strands he still draws; with none, a bowl cut's 1.5 mm temple was chips of
  // card on bare skin. And only where the vertices grow hair too: the map grazes the throat and reads the nape there)
  float own = smoothstep(0.0, 0.2, vHairEdit.y);
  hair = max(hair, uStandIn * mix(mix(0.6, 0.92, smoothstep(0.004, 0.009, sm.y)), 0.12, fine) * grows * smoothstep(0.0002, 0.0018, sm.y) * own * vHair.w);
  // (and where hair too long for a coat grows, whose shell length is nothing (0.3 mm where
  // it is gathered, scalpMap.ts's mark): the roots of the cards left out at a level
  // are the skin's to carry. 20 Dec 2026: without it a ponytail, a bob or straight hair was bald back to the crown at L0
  // and L1, whose coarser cards start behind the hairline, and bald altogether at L3 and L4, which draw no cards)
  float rooted = (1.0 - smoothstep(0.0004, 0.0009, sm.y)) * (1.0 - smoothstep(0.3, 0.6, vHairEdit.z)) * graze * own;
  hair = max(hair, uStandIn * 0.93 * rooted * smoothstep(0.15, 0.6, cover));
  // 360 waves: the ripples running out from the crown (his strands' and his coat's, render/shellMaterial.ts), in the
  // head's hair's tone too: his coat shades them under his strands, and here, where cards stand in for the strands,
  // they are all there is of them
  float ripple = sin(distance(p, uCrown) * 520.0 + 2.0 * sin(p.x * 61.0 + p.z * 47.0));
  hair = clamp(hair * (1.0 + 0.3 * uShellWaves * ripple * (1.0 - faceHair)), 0.0, 1.0);
  // the hair's colour as it looks on skin (his: the fibre's colour, lifted and darkened), a part's own, greying
  float dye = uDye.x * smoothstep(uDye.z - 0.01, uDye.z + 0.01, p.y) * step(uDye.y, 0.0);
  vec3 hairAlbedo = pow(mix(uHairBase, uDyeColor, dye), vec3(0.7)) * 0.75;
  int part = int(vHairEdit.z + 0.5);
  if (part > 0) { vec4 own = uPartColor[part - 1]; hairAlbedo = mix(hairAlbedo, pow(own.rgb, vec3(0.7)) * 0.75, own.a); }
  hairAlbedo = mix(hairAlbedo, vec3(0.46, 0.45, 0.43), uGrey * 0.75);
  vec3 albedo = mix(skin, hairAlbedo, hair);
  // (the brows where the map's outline is the brows' own only: his brows take the map's outline, which is any hair's,
  // the head's too, so where the head's hair came near they painted brow hairs in it. The brows have no cover on the
  // map, and near them the worker gives every other outline a little: grow.ts ownBrows)
  float browOwn = 1.0 - smoothstep(0.0, 0.5 / 255.0, sm.z);
  vec3 browDir; float browBody;
  float brow = brows(p, mix(-1.0, sm.x, browOwn), browDir, browBody) * vHair.w;
  albedo = mix(albedo, uBrowColor * 1.4, browBody * vHair.w);
  albedo = mix(albedo, uBrowColor, brow);
  hmHair = max(hair, brow * 0.7);
  // the hairline's view (his head material's editor overlay): where the head's hair grows, amber, and its outline, a
  // bright line; the head's hair and the sideburns' only (the map's outline is the face's hair's too: not the beard's,
  // the moustache's or the brows', parts 1 to 3, nor inside the brows' shape), nor where the map's lookup grazes
  if (uHairOverlay > 1.5) {
    // (the face's: where the beard and the moustache grow (the vertices' coverage) and the brows' shape, amber; their
    // outlines are the points' own lines, faceNodes.ts)
    float fz = max(faceHair * clamp(vHairEdit.y, 0.0, 1.0), smoothstep(0.0, 0.15, browBody));
    albedo = mix(albedo, vec3(0.9, 0.55, 0.18), 0.45 * fz * vHair.w);
  } else if (uHairOverlay > 0.0) {
    float hl = sm.x - 0.3;
    float notFace = (1.0 - smoothstep(0.3, 0.6, vHairEdit.z) * (1.0 - smoothstep(3.4, 3.7, vHairEdit.z))) * (1.0 - step(0.002, browBody));
    float shown = uHairOverlay * graze * notFace * vHair.w;
    float line = 1.0 - smoothstep(0.8, 2.0, abs(hl) / max(fwidth(hl), 1e-6));
    albedo = mix(albedo, vec3(0.9, 0.55, 0.18), 0.45 * scalpEdge(sm.x) * shown);
    albedo = mix(albedo, vec3(1.0, 0.92, 0.6), line * shown);
  }
  return albedo;
}
`;

let his: string | null = null;

/** the paint into the skin's program (after skin.ts patchSkin: its albedo line is where the paint goes) */
export function patchHairPaint(sh: { vertexShader: string; fragmentShader: string }): void {
  his ??= hisFunctions();
  const albedo = 'diffuseColor.rgb = chmSkinAlbedo(vChmUv);';
  if (!sh.fragmentShader.includes(albedo)) throw new Error('hair: the skin\'s albedo line is not where the paint expects it');
  sh.vertexShader = VERT_PARS + sh.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>' + VERT_MAIN);
  // (after three's common chunk: his functions use its PI)
  if (!sh.fragmentShader.includes('#include <common>')) throw new Error('hair: the skin has no common chunk to follow');
  const pars = /* glsl */ `#ifndef textureCube
#define textureCube texture
#endif
${scalpMapLookupGlsl}
uniform float uHairPaint;
uniform float uHairOverlay;
uniform float uShellWaves;
uniform vec3 uCrown;
uniform vec3 uHairBase;
uniform float uGrey;
uniform vec3 uDyeColor;
uniform vec4 uDye;
uniform vec4 uPartColor[6];
varying vec4 vHair;
varying vec3 vHairComb;
varying vec4 vHairEdit;
${his}
${FRAG_MAIN}
`;
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>\n${pars}`)
    .replace(albedo, `${albedo}\n\tdiffuseColor.rgb = hmPaint(diffuseColor.rgb);`)
    .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n\troughnessFactor = mix(roughnessFactor, 0.75, hmHair);')
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
\tmaterial.specularColor *= 1.0 - 0.8 * hmHair;
\tmaterial.specularColorBlended *= 1.0 - 0.8 * hmHair;
#ifdef USE_SHEEN
\tmaterial.sheenColor *= 1.0 - hmHair;
#endif
#ifdef USE_CLEARCOAT
\tmaterial.clearcoat *= 1.0 - hmHair;
#endif`);
}
