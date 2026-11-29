// What the street people's heads take of their hairstyle where the cards are not drawn and under them (src/hair/street.ts
// draws the cards): the style's scalp map, the hair's colour as his head material paints the skin under hair, at the
// far level, beyond the cards' range, under a cap or a head load. Shared by the people's material (src/npc/materials.ts)
// and the cards' (no import of either: both read it).
//
// Cost (perf-gate): a head's pixel at the near levels one fetch of the scalp maps (64 x 1024, R8: 64 kB) and a few
// operations; a head's vertex at the far level the same. Nothing for the body, nothing on the CPU.
import * as THREE from 'three';
import { hairBaseColor } from './vendor/hair/color';
import { HAIR_SLOTS, SCALP_SIZE, coloursFrom } from './slots';

/** the four hair colours the simulation picks between, as his base colours (single-fibre transmittance, linear) and
 *  their share of grey strands; the editor's hair library sets them (settings.hair c0..c3) */
export const hairColours = { value: Array.from({ length: 4 }, () => new THREE.Vector3()) };
export const hairGreys = { value: new THREE.Vector4() };
export function setHairColours(saved: Record<string, unknown> | undefined): void {
  coloursFrom(saved).forEach((c, k) => {
    const [r, g, b] = hairBaseColor(c);
    hairColours.value[k].set(r, g, b);
    hairGreys.value.setComponent(k, c.grey);
  });
}
setHairColours(undefined);

/** the styles' scalp maps, one under another (none yet: no hair, until the pack is in) */
const none = new THREE.DataTexture(new Uint8Array(4), 1, 1, THREE.RedFormat, THREE.UnsignedByteType);
none.needsUpdate = true;
export const scalpMaps: { value: THREE.Texture } = { value: none };
/** where each sex's scalp maps are looked up from in the rest pose (the man's, the woman's) */
export const scalpCentres = { value: [new THREE.Vector3(0, 1.615, 0.016), new THREE.Vector3(0, 1.575, 0.002)] };
/** the people built here (on the rig, src/npc/assets.ts: Low and Medium, and every child) wear the styles grown on the
 *  Sketchfab heads: a built head's rest place onto the style's head, a sex's two: (the built head's crown, the scale),
 *  (the style head's crown). Each crown is the top of the head's skin over the middle of its depth, measured on the
 *  middle level (19 Nov 2026: the skin wholly on the head bone; the built heads' region 13, the Sketchfab heads' 0):
 *    built man      x +-0.0953  y 1.5471..1.7485  z -0.1097..0.1126   Sketchfab man    x +-0.0966  y ..1.7483  z -0.0968..0.1120
 *    built woman    x +-0.0837  y 1.5346..1.7485  z -0.1068..0.1075   Sketchfab woman  x +-0.0909  y ..1.6907  z -0.1056..0.1010
 *  The rig's head joint sits 4 cm further under its crown than the Sketchfab heads' do (0.238 m against 0.194), so the
 *  fit is at the crown, not the joint. The scale is the mean of the width's and the depth's (Sketchfab over built):
 *  the man's 1.014 and 0.940, the woman's 1.087 and 0.964 */
export const BUILT_FIT = { m: { built: [0, 1.7485, 0.00145], style: [0.00025, 1.7483, 0.0076], scale: 0.977 }, f: { built: [0, 1.7485, 0.00035], style: [0, 1.6907, -0.0023], scale: 1.026 } };
export const scalpFits = { value: [new THREE.Vector4(...BUILT_FIT.m.built, BUILT_FIT.m.scale), new THREE.Vector4(...BUILT_FIT.m.style, 0),
  new THREE.Vector4(...BUILT_FIT.f.built, BUILT_FIT.f.scale), new THREE.Vector4(...BUILT_FIT.f.style, 0)] };

export function scalpUniforms(): Record<string, { value: unknown }> {
  return { uHairScalp: scalpMaps, uScalpC: scalpCentres, uScalpFit: scalpFits, uHairBase: hairColours, uHairGrey: hairGreys };
}

/** In the people's GLSL: `hairScalp(p, style, woman)`, how much of a head's skin at its rest place p is under the
 *  style's hair, 0 .. 1 (the octahedral map of tools/hair/bake.ts scalpCover; slots.ts octDecode is its other half);
 *  `hairTint(colour)`, the colour of the skin under a person's hair (his head material's: the hair's mass under the
 *  sky, base^0.75 x 0.7, its grey strands' share as their mean) */
export const SCALP_GLSL = /* glsl */ `
  uniform sampler2D uHairScalp;
  uniform vec3 uScalpC[2];
  uniform vec4 uScalpFit[4];
  // a built head's rest place on the style's head, and back
  vec3 scalpFit(vec3 p, bool woman) { int k = woman ? 2 : 0; return (p - uScalpFit[k].xyz) * uScalpFit[k].w + uScalpFit[k + 1].xyz; }
  vec3 scalpUnfit(vec3 p, bool woman) { int k = woman ? 2 : 0; return (p - uScalpFit[k + 1].xyz) / uScalpFit[k].w + uScalpFit[k].xyz; }
  uniform vec3 uHairBase[4];
  uniform vec4 uHairGrey;
  float hairScalp(vec3 p, float style, bool woman) {
    vec3 d = p - uScalpC[woman ? 1 : 0];
    d /= max(abs(d.x) + abs(d.y) + abs(d.z), 1e-6);
    vec2 o = d.xz;
    if (d.y < 0.0) o = (1.0 - abs(d.zx)) * vec2(d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0);
    // (inside the style's own square: the next one's edge is not blended in)
    vec2 uv = clamp(o * 0.5 + 0.5, vec2(${(0.5 / SCALP_SIZE).toFixed(6)}), vec2(${(1 - 0.5 / SCALP_SIZE).toFixed(6)}));
    return texture(uHairScalp, vec2(uv.x, (uv.y + floor(style + 0.5)) / ${HAIR_SLOTS.toFixed(1)})).r;
  }
  vec3 hairTint(float colour) {
    int k = int(clamp(colour, 0.0, 3.0) + 0.5);
    return mix(pow(uHairBase[k], vec3(0.75)) * 0.7, vec3(0.45, 0.44, 0.41), uHairGrey[k]);
  }`;
