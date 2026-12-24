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

/** the style heads every style was grown on (the Sketchfab man's and woman's): the crown, measured as above, and the
 *  width and depth of the skin wholly on the head bone */
export const STYLE_HEAD = { m: { crown: BUILT_FIT.m.style, w: 0.1932, d: 0.2088 }, f: { crown: BUILT_FIT.f.style, w: 0.1818, d: 0.2066 } };
/** skeletons the fits below are held for (people.json skeletons: the rig's, the two Sketchfab people's, Adam's) */
export const SKEL_FITS = 16;
/** Adam's heads (6 Dec 2026: the street's people are Adam's, src/npc/outfits.ts) wear the same styles, each body's
 *  head (its own skeleton) put on the style head of its sex: p * s + t, each axis its own (an Adam head is deeper for
 *  its width than the Sketchfab ones: 1.18 to 1.25 against 1.08 and 1.14), the height as the mean of the width's and the
 *  depth's (humans/index.json `fit`: tools/npc/people/scalpfit.py, from the head measured as the heads above were).
 *  Two a skeleton: (s, 1 where the head is Adam's), (t); the rig's and the Sketchfab people's left as they are
 *  (BUILT_FIT; their own) */
export const skelFits = { value: Array.from({ length: SKEL_FITS * 2 }, (_, k) => (k % 2 ? new THREE.Vector4(0, 0, 0, 0) : new THREE.Vector4(1, 1, 1, 0))) };
/** The fitted head's shape is still its own: a buzz cut's short hairs over the top of man-1's head were four in five under
 *  his skin, 2.6 mm at the middle and 8 mm at the most. So for each skeleton, how far out its scalp lies from the style
 *  head's in each direction from the scalp maps' centre (index.json `dr`, scalpfit.py: an octahedral map as the scalp
 *  maps', SCALP_SIZE square, (dr / DR_STEP + 128) a byte), a skeleton a square, one under another; the cards are moved out
 *  or in along their direction by it (street.ts), each keeping its height over the scalp it was grown on. 64 kB */
const DR_STEP = 0.0002;
const drBytes = new Uint8Array(SCALP_SIZE * SCALP_SIZE * SKEL_FITS).fill(128);
const drTex = new THREE.DataTexture(drBytes, SCALP_SIZE, SCALP_SIZE * SKEL_FITS, THREE.RedFormat, THREE.UnsignedByteType);
drTex.magFilter = drTex.minFilter = THREE.LinearFilter;
drTex.needsUpdate = true;
export const skelDr = { value: drTex as THREE.Texture };
export function setSkelFits(bodies: Record<string, { skel: number; female: boolean; fit?: number[]; dr?: string }>): void {
  for (const b of Object.values(bodies)) {
    if (!b.fit || b.skel <= 0 || b.skel >= SKEL_FITS) continue;
    const [sx, sy, sz, tx, ty, tz] = b.fit;
    skelFits.value[b.skel * 2].set(sx, sy, sz, 1);
    skelFits.value[b.skel * 2 + 1].set(tx, ty, tz, 0);
    if (b.dr) {
      const raw = atob(b.dr);
      if (raw.length !== SCALP_SIZE * SCALP_SIZE) continue;
      const at = b.skel * SCALP_SIZE * SCALP_SIZE;
      for (let i = 0; i < raw.length; i++) drBytes[at + i] = raw.charCodeAt(i);
    }
  }
  drTex.needsUpdate = true;
}

export function scalpUniforms(): Record<string, { value: unknown }> {
  return { uHairScalp: scalpMaps, uScalpC: scalpCentres, uScalpFit: scalpFits, uSkelFit: skelFits, uSkelDr: skelDr, uHairBase: hairColours, uHairGrey: hairGreys };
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
  // a skeleton's own head (Adam's) on the style's head, and back; whether skeleton s's head is one
  uniform vec4 uSkelFit[${SKEL_FITS * 2}];
  vec3 skelFit(vec3 p, int s) { return p * uSkelFit[2 * s].xyz + uSkelFit[2 * s + 1].xyz; }
  vec3 skelUnfit(vec3 p, int s) { return (p - uSkelFit[2 * s + 1].xyz) / uSkelFit[2 * s].xyz; }
  bool skelOwnHead(int s) { return uSkelFit[2 * s].w > 0.5; }
  // a style's point p (on the style head) moved out or in along its direction from the centre by how far skeleton s's
  // fitted scalp lies from the style head's there (uSkelDr), so it keeps its height over the scalp; all of it within
  // 17 cm of the centre, none past 25 (long hair hanging well clear of the head keeps its fall)
  uniform sampler2D uSkelDr;
  vec3 skelOnto(vec3 p, int s, bool woman) {
    vec3 d = p - uScalpC[woman ? 1 : 0];
    float r = length(d);
    vec3 n = d / max(abs(d.x) + abs(d.y) + abs(d.z), 1e-6);
    vec2 o = n.xz;
    if (n.y < 0.0) o = (1.0 - abs(n.zx)) * vec2(n.x >= 0.0 ? 1.0 : -1.0, n.z >= 0.0 ? 1.0 : -1.0);
    vec2 uv = clamp(o * 0.5 + 0.5, vec2(${(0.5 / SCALP_SIZE).toFixed(6)}), vec2(${(1 - 0.5 / SCALP_SIZE).toFixed(6)}));
    float dr = (textureLod(uSkelDr, vec2(uv.x, (uv.y + float(s)) / ${SKEL_FITS.toFixed(1)}), 0.0).r * 255.0 - 128.0) * ${DR_STEP.toFixed(4)};
    return p + d / max(r, 1e-5) * dr * (1.0 - smoothstep(0.17, 0.25, r));
  }
  uniform vec3 uHairBase[4];
  uniform vec4 uHairGrey;
  float hairScalp(vec3 p, float style, bool woman) {
    vec3 d = p - uScalpC[woman ? 1 : 0];
    d /= max(abs(d.x) + abs(d.y) + abs(d.z), 1e-6);
    vec2 o = d.xz;
    if (d.y < 0.0) o = (1.0 - abs(d.zx)) * vec2(d.x >= 0.0 ? 1.0 : -1.0, d.z >= 0.0 ? 1.0 : -1.0);
    // (inside the style's own square: the next one's edge is not blended in)
    vec2 uv = clamp(o * 0.5 + 0.5, vec2(${(0.5 / SCALP_SIZE).toFixed(6)}), vec2(${(1 - 0.5 / SCALP_SIZE).toFixed(6)}));
    // (the map is the share of the skin the cards' footprints cover: on top of a buzz cut 0.5 to 0.6, which left dark
    // skin between the hairs on Adam's heads (6 Dec 2026). Short hair hides more of the scalp than its footprint: the
    // paint is the share uncovered taken to the power 2.5, 0.55 painted 0.86)
    float c = texture(uHairScalp, vec2(uv.x, (uv.y + floor(style + 0.5)) / ${HAIR_SLOTS.toFixed(1)})).r;
    return 1.0 - pow(1.0 - c, 2.5);
  }
  vec3 hairTint(float colour) {
    int k = int(clamp(colour, 0.0, 3.0) + 0.5);
    return mix(pow(uHairBase[k], vec3(0.75)) * 0.7, vec3(0.45, 0.44, 0.41), uHairGrey[k]);
  }`;
