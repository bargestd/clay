// The eyes' and the mouth's materials (Phase 7, ADR-0011 §Eyes and teeth): drawn by the shader from the DNA alone, so
// a change to them is a uniform, never a bake.
//
// Eyes: the eyeball's own texture (MakeHuman's brown_eye, face-eyes.jpg) gives the sclera (its veins and shading); the
// iris is drawn over it from the DNA, round each eye's iris centre in that texture's UV:
// - the iris: `irisColor` with radial fibres, crypts, the collarette and its pupillary zone (warmer: a pattern's
//   `central` share is central heterochromia), contraction furrows, the pupillary ruff; `pupil` its size (2 to 8 mm of
//   an 11.7 mm iris); `limbalRing` the dark ring at its edge; `irisPattern` one of IRIS_PATTERNS;
// - the sclera: whiter than the texture, `scleraTint` yellowing it and raising its veins; a baby's bluer;
// - the age: the arcus (a grey ring inside the limbus) from 55;
// - the refraction: the iris is looked up where the ray bent by the cornea (n 1.376, 2.5 mm over the iris's middle,
//   nothing at the limbus) meets it, so from the side it turns toward the viewer as a real one does;
// - the cornea: the mesh has none (MakeHuman's see-through cornea is left out, face.json), so the clearcoat (the tear
//   film) takes a cornea's normal over the iris: a 7.8 mm sphere, from the UV's offset round the iris (u → x, v → y,
//   18.3 UV a metre) in the eyeball's frame, turned with the gaze (the expressions' uEyeR); the eyeball's own normal
//   beyond (the fitted eyeball is no sphere: its radius runs 11 to 16 mm). The catchlight sits where a cornea's would;
// - the occlusion: head-fixed, from the model's normal (over the iris's dish, its place on the eyeball): darker toward
//   the corners and under the upper lid.
// Teeth: the texture's teeth and gums apart (the gums by their redness): the teeth to the shade (`teethColor`, older
// yellower, a child's whiter), the gums to a pink that the melanin browns (physiological gum pigmentation); the
// tongue and teeth darker with depth into the mouth (behind the incisors' front, model z, and out past the incisors).
// Cost (the cost note): the eyes 1 fetch (their map) and 3 value noises; the teeth and tongue 1 fetch.
import type { Color, HumanEyes, HumanMouth, HumanSkin } from './dna.gen';

// ---- the eye texture's iris (tools: measured on face-eyes.jpg, 512²; the red region's centre and 97th-percentile radius)
/** the iris centres in UV: the right eye's (u > 0.5), the left's */
export const IRIS_UV: readonly [readonly [number, number], readonly [number, number]] = [[0.7048, 0.7068], [0.2885, 0.295]];
/** the iris's radius in UV (5.8 mm on the eyeball) */
export const IRIS_R = 0.108;

export const IRIS_PATTERNS = ['default', 'fine', 'crypts', 'furrowed', 'central'] as const;
export type IrisPattern = (typeof IRIS_PATTERNS)[number];
export const IRIS_PATTERN_TITLES: Record<IrisPattern, [string, string]> = {
  default: ['Default', 'Fibres, a few crypts, a soft collarette'],
  fine: ['Fine', 'Silky radial fibres, few crypts: common in blue and grey irises'],
  crypts: ['Crypts', 'Deep crypts (Fuchs\') and a strong collarette'],
  furrowed: ['Furrowed', 'Contraction furrows: rings round the outer iris'],
  central: ['Central', 'Central heterochromia: an amber ring round the pupil'],
};
/** fibres, crypts, collarette, central; furrows */
const PATTERN: Record<IrisPattern, [number, number, number, number, number]> = {
  default: [1, 0.5, 0.5, 0.25, 0.2],
  fine: [1.25, 0.12, 0.3, 0.1, 0.05],
  crypts: [0.85, 1, 0.8, 0.3, 0.2],
  furrowed: [0.9, 0.35, 0.45, 0.2, 1],
  central: [1, 0.45, 0.6, 1, 0.2],
};

/** iris colours to start from (sRGB) */
export const IRIS_SWATCHES: readonly { name: string; c: Color }[] = [
  { name: 'Dark brown', c: [0.16, 0.09, 0.05] }, { name: 'Brown', c: [0.36, 0.25, 0.16] }, { name: 'Amber', c: [0.62, 0.42, 0.16] },
  { name: 'Hazel', c: [0.46, 0.4, 0.22] }, { name: 'Green', c: [0.36, 0.48, 0.3] }, { name: 'Blue', c: [0.36, 0.52, 0.7] },
  { name: 'Grey', c: [0.5, 0.55, 0.58] },
];

const lin = (c: number) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const smooth = (a: number, b: number, x: number) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export interface EyesUniforms {
  [k: string]: { value: unknown };
  uEyIris: { value: [number, number, number] }; uEyCollar: { value: [number, number, number] };
  /** pupil (fraction of the iris), limbal ring, sclera tint, arcus */
  uEyA: { value: [number, number, number, number] };
  /** fibres, crypts, collarette, central */
  uEyP: { value: [number, number, number, number] };
  /** furrows, baby, the iris centres' radius (UV), – */
  uEyQ: { value: [number, number, number, number] };
}
export function eyesUniforms(): EyesUniforms {
  return {
    uEyIris: { value: [0.1, 0.05, 0.02] }, uEyCollar: { value: [0.2, 0.1, 0.03] },
    uEyA: { value: [0.42, 0.5, 0, 0] }, uEyP: { value: [...PATTERN.default.slice(0, 4)] as [number, number, number, number] },
    uEyQ: { value: [PATTERN.default[4], 0, IRIS_R, 0] },
  };
}

/** the eyes' DNA at an age into the uniforms */
export function applyEyes(u: EyesUniforms, e: HumanEyes, age: number): void {
  const c = e.irisColor;
  u.uEyIris.value = [lin(c[0]), lin(c[1]), lin(c[2])];
  // (the pupillary zone: the iris's colour toward amber, lighter)
  const amber = [0.66, 0.46, 0.18];
  u.uEyCollar.value = [0, 1, 2].map((k) => lin(clamp01(c[k] * 0.55 + amber[k] * 0.45))) as [number, number, number];
  const pupil = 0.18 + 0.48 * clamp01(e.pupil);
  u.uEyA.value = [pupil, clamp01(e.limbalRing), clamp01(e.scleraTint), smooth(55, 85, age)];
  const p = PATTERN[(IRIS_PATTERNS as readonly string[]).includes(e.irisPattern) ? (e.irisPattern as IrisPattern) : 'default'];
  u.uEyP.value = [p[0], p[1], p[2], p[3]];
  u.uEyQ.value = [p[4], 1 - smooth(0.5, 3, age), IRIS_R, 0];
}

// ---- the eyes' shader
const EYES_VERT_DECL = `varying vec3 vChmEyeN;
varying vec3 vChmEyeX;
varying vec3 vChmEyeY;
varying vec3 vChmEyeZ;
`;
/** after project_vertex: the normal in the model's frame (head-fixed, for the occlusion); the eyeball's frame in view
 *  space (u → x and v → y round the iris, the gaze z), turned with the gaze by the expressions' uEyeR */
const EYES_VERT = `
\t{
\t\tmat3 chmR = mat3(1.0);
\t\tif (aEye > 0.5) chmR = uEyeR[int(aEye - 0.5)];
\t\tvChmEyeN = normalize(objectNormal);
\t\tvChmEyeX = normalMatrix * (chmR * vec3(1.0, 0.0, 0.0));
\t\tvChmEyeY = normalMatrix * (chmR * vec3(0.0, 1.0, 0.0));
\t\tvChmEyeZ = normalMatrix * (chmR * vec3(0.0, 0.0, 1.0));
\t}`;

const EYES_FRAG_DECL = `${EYES_VERT_DECL}uniform vec3 uEyIris;
uniform vec3 uEyCollar;
uniform vec4 uEyA;
uniform vec4 uEyP;
uniform vec4 uEyQ;
float chmEyHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
/** value noise, periodic in x over n cells (the angle round the iris) */
float chmEyNoise(vec2 p, float n) {
\tvec2 i = floor(p), f = fract(p);
\tf = f * f * (3.0 - 2.0 * f);
\tfloat x0 = mod(i.x, n), x1 = mod(i.x + 1.0, n);
\treturn mix(mix(chmEyHash(vec2(x0, i.y)), chmEyHash(vec2(x1, i.y)), f.x), mix(chmEyHash(vec2(x0, i.y + 1.0)), chmEyHash(vec2(x1, i.y + 1.0)), f.x), f.y);
}
`;

/** after map_fragment: the iris over the sclera, the occlusion; chmIris (the iris's share) for the roughness */
const EYES_MAP = `
\tfloat chmIris = 0.0;
\tfloat chmAo = 1.0;
\tvec2 chmD = vec2(0.0);
\t{
\t\tvec2 chmC = vMapUv.x > 0.5 ? vec2(${IRIS_UV[0][0]}, ${IRIS_UV[0][1]}) : vec2(${IRIS_UV[1][0]}, ${IRIS_UV[1][1]});
\t\tvec2 d0 = (vMapUv - chmC) / uEyQ.z;
\t\tfloat r0 = length(d0);
\t\t// the cornea's refraction (n 1.376): the iris is seen where the bent ray meets it, not the straight one; the cornea
\t\t// 2.5 mm over the iris's middle, nothing at the limbus (in the eyeball's frame, metres)
\t\tvec3 chmV = normalize(vViewPosition);
\t\tvec3 ve = vec3(dot(chmV, normalize(vChmEyeX)), dot(chmV, normalize(vChmEyeY)), dot(chmV, normalize(vChmEyeZ)));
\t\tvec2 qm = d0 * ${(IRIS_R / 18.3).toFixed(6)};
\t\tfloat hc = max(sqrt(max(0.0078 * 0.0078 - dot(qm, qm), 0.0)) - 0.0053, 0.0);
\t\tvec3 ri = -ve;
\t\tvec3 rt = refract(ri, normalize(vec3(qm, sqrt(max(0.0078 * 0.0078 - dot(qm, qm), 1e-8)))), 1.0 / 1.376);
\t\tvec2 d = d0 + hc * (rt.xy / max(-rt.z, 0.25) - ri.xy / max(-ri.z, 0.25)) / ${(IRIS_R / 18.3).toFixed(6)};
\t\tfloat r = length(d);
\t\tfloat a = atan(d.y, d.x) / 6.2831853 + 0.5;
\t\tfloat p = uEyA.x;
\t\tfloat t = clamp((r - p) / (1.0 - p), 0.0, 1.0);
\t\t// the sclera: the texture whiter, then the tint (yellow, the veins up) and a baby's blue
\t\tvec3 tex = diffuseColor.rgb;
\t\tfloat lum = dot(tex, vec3(0.2126, 0.7152, 0.0722));
\t\tfloat vein = clamp((tex.r - tex.g) * 5.0 - 0.15, 0.0, 1.0);
\t\tvec3 scl = mix(vec3(lum), tex, 0.3) * 1.08;
\t\tscl *= mix(vec3(1.0), vec3(1.0, 0.86, 0.62), 0.55 * uEyA.z);
\t\tscl = mix(scl, vec3(0.5, 0.09, 0.07) * lum, vein * (0.18 + 0.55 * uEyA.z));
\t\tscl *= mix(vec3(1.0), vec3(0.9, 0.95, 1.04), uEyQ.y);
\t\tscl *= 1.0 - uEyA.y * 0.3 * (1.0 - smoothstep(1.0, 1.18, r0));
\t\t// the iris
\t\tfloat n1 = chmEyNoise(vec2(a * 64.0, t * 3.0), 64.0);
\t\tfloat n2 = chmEyNoise(vec2(a * 160.0, t * 7.0 + 11.0), 160.0);
\t\tfloat n3 = chmEyNoise(vec2(a * 22.0, t * 4.0 + 5.0), 22.0);
\t\tfloat wob = chmEyNoise(vec2(a * 14.0, 3.0), 14.0);
\t\tvec3 iris = uEyIris * (0.82 + uEyP.x * (0.55 * (n1 - 0.5) + 0.4 * (n2 - 0.5)));
\t\tfloat zone = 1.0 - smoothstep(0.24, 0.36, t + 0.08 * (wob - 0.5));
\t\tiris = mix(iris, uEyCollar, zone * (0.22 + 0.65 * uEyP.w));
\t\tfloat collar = exp(-pow((t - 0.33 - 0.08 * (wob - 0.5)) / 0.045, 2.0));
\t\tiris *= 1.0 + 0.45 * uEyP.z * collar;
\t\tfloat crypt = smoothstep(0.6, 0.8, n3) * smoothstep(0.32, 0.42, t) * (1.0 - smoothstep(0.75, 0.88, t));
\t\tiris *= 1.0 - 0.55 * uEyP.y * crypt;
\t\tfloat furrow = 0.5 + 0.5 * cos(t * 6.2831853 * 4.0 + 1.3);
\t\tiris *= 1.0 - 0.3 * uEyQ.x * furrow * smoothstep(0.5, 0.65, t);
\t\tiris *= mix(0.45, 1.0, smoothstep(0.0, 0.06, t));
\t\tiris *= 1.0 - uEyA.y * 0.85 * smoothstep(0.76, 0.98, t);
\t\tiris *= 1.0 - 0.25 * smoothstep(0.55, 1.0, t);
\t\tiris = mix(iris, vec3(0.42, 0.43, 0.45), uEyA.w * 0.65 * smoothstep(0.84, 0.95, t));
\t\tfloat pupil = 1.0 - smoothstep(p - 0.012, p + 0.012, r);
\t\tiris = mix(iris, vec3(0.006), pupil);
\t\tchmIris = 1.0 - smoothstep(0.985, 1.05, r0);
\t\tdiffuseColor.rgb = mix(scl, iris, chmIris);
\t\t// the occlusion (head-fixed: the model's normal; over the iris's dish, its place on the eyeball): toward the
\t\t// corners, under the upper lid, a little over the lower
\t\tvec2 nn = mix(normalize(vChmEyeN).xy, d0 * 0.48, chmIris);
\t\tfloat nz = sqrt(max(1.0 - dot(nn, nn), 0.0));
\t\tchmAo = (1.0 - 0.5 * smoothstep(0.86, 0.5, nz)) * (1.0 - 0.45 * smoothstep(0.18, 0.5, nn.y)) * (1.0 - 0.2 * smoothstep(0.35, 0.6, -nn.y));
\t\tdiffuseColor.rgb *= chmAo;
\t\tchmD = d0;
\t}`;

/** after roughnessmap_fragment: the iris drier than the sclera's wet surface (the clearcoat is the tear film) */
const EYES_ROUGH = `
\troughnessFactor = mix(roughnessFactor, 0.6, chmIris);`;

/** after clearcoat_normal_fragment_begin: over the iris, a cornea's normal (a 7.8 mm sphere over the 5.85 mm limbus,
 *  from the UV's offset at 18.3 UV a metre) for the tear film; the eyeball's own beyond */
const EYES_CORNEA = `
\t{
\t\tvec2 q = chmD * ${(IRIS_R / 18.3).toFixed(6)};
\t\tfloat rho = length(q);
\t\tvec3 cn = normalize(vec3(q, sqrt(max(0.0078 * 0.0078 - rho * rho, 1e-8))));
\t\tvec3 nv = normalize(cn.x * vChmEyeX + cn.y * vChmEyeY + cn.z * vChmEyeZ);
\t\tclearcoatNormal = normalize(mix(nv, clearcoatNormal, smoothstep(0.0056, 0.0063, rho)));
\t}`;

/** after lights_physical_fragment (three r186 lights the direct specular from specularColorBlended, the indirect from
 *  specularColor): the occluded eyeball shines less; the iris none of its own (it lies behind the
 *  cornea, in the aqueous: the tear film's clearcoat is its only shine, and the pupil stays black under it) */
const EYES_SPEC = `
\tmaterial.specularColor *= chmAo * (1.0 - 0.95 * chmIris);
\tmaterial.specularColorBlended *= chmAo * (1.0 - 0.95 * chmIris);
\tmaterial.specularF90 *= chmAo * (1.0 - 0.95 * chmIris);
#ifdef USE_CLEARCOAT
\tmaterial.clearcoat *= mix(0.35, 1.0, chmAo);
#endif`;

/** the eyes' program: put after the live/expression patch (it reads its aEye and uEyeR) */
export function patchEyes(sh: { vertexShader: string; fragmentShader: string; uniforms: Record<string, unknown> }, u: EyesUniforms): void {
  Object.assign(sh.uniforms, u);
  sh.vertexShader = EYES_VERT_DECL + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>${EYES_VERT}`);
  sh.fragmentShader = EYES_FRAG_DECL + sh.fragmentShader
    .replace('#include <map_fragment>', `#include <map_fragment>${EYES_MAP}`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${EYES_ROUGH}`)
    .replace('#include <clearcoat_normal_fragment_begin>', `#include <clearcoat_normal_fragment_begin>${EYES_CORNEA}`)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>${EYES_SPEC}`);
}

// ---- the mouth: teeth, gums, tongue
export interface MouthUniforms {
  [k: string]: { value: unknown };
  uTtShade: { value: [number, number, number] }; uTtGum: { value: [number, number, number] };
  /** the incisors' front (model z), on */
  uTtMouth: { value: [number, number] };
}
export function mouthUniforms(): MouthUniforms {
  return { uTtShade: { value: [0.85, 0.8, 0.7] }, uTtGum: { value: [0.55, 0.12, 0.13] }, uTtMouth: { value: [0, 0] } };
}

/** the teeth's shade (sRGB) for the DNA's shade at an age: 0 white … 1 yellowed; an adult's teeth yellow with the years,
 *  a child's are whiter */
export function teethRgb(shade: number, age: number): [number, number, number] {
  const s = clamp01(shade + 0.3 * smooth(35, 85, age) - 0.15 * (1 - smooth(8, 20, age)));
  const W = [0.96, 0.95, 0.91], M = [0.93, 0.88, 0.77], Y = [0.82, 0.71, 0.5];
  return [0, 1, 2].map((k) => (s < 0.5 ? W[k] + (M[k] - W[k]) * s * 2 : M[k] + (Y[k] - M[k]) * (s - 0.5) * 2)) as [number, number, number];
}
/** the gums (sRGB): a coral pink, browned by the melanin (physiological pigmentation, common in deeper skin) */
export function gumRgb(melanin: number): [number, number, number] {
  const m = smooth(0.35, 1, melanin) * 0.75;
  const P = [0.82, 0.42, 0.44], B = [0.42, 0.2, 0.19];
  return [0, 1, 2].map((k) => P[k] + (B[k] - P[k]) * m) as [number, number, number];
}

export function applyMouth(u: MouthUniforms, m: HumanMouth, skin: HumanSkin, age: number): void {
  u.uTtShade.value = teethRgb(m.teethColor, age).map(lin) as [number, number, number];
  u.uTtGum.value = gumRgb(skin.melanin).map(lin) as [number, number, number];
}

const MOUTH_VERT_DECL = `uniform vec2 uTtMouth;
varying float vChmDepth;
`;
/** the depth into the mouth: behind the incisors' front, and out from the middle past the incisors (the cheeks' side) */
const MOUTH_VERT = `
\tvChmDepth = uTtMouth.y > 0.5 ? max(uTtMouth.x - transformed.z, 0.0) + 0.8 * max(abs(transformed.x) - 0.012, 0.0) : 0.0;`;
const MOUTH_FRAG_DECL = `uniform vec3 uTtShade;
uniform vec3 uTtGum;
varying float vChmDepth;
`;
/** after map_fragment: (teeth) the teeth to the shade and the gums to theirs; both darker with depth into the mouth */
const TEETH_MAP = `
\tfloat chmGum = 0.0;
\tfloat chmAo = mix(0.15, 1.0, exp(-vChmDepth / 0.01));
\t{
\t\tvec3 t = diffuseColor.rgb;
\t\tchmGum = smoothstep(0.03, 0.1, t.r - max(t.g, t.b));
\t\tfloat l = dot(t, vec3(0.2126, 0.7152, 0.0722));
\t\tvec3 tooth = uTtShade * clamp(l / 0.45, 0.0, 1.1);
\t\tvec3 gum = uTtGum * clamp(t.r / 0.3, 0.0, 1.2);
\t\tdiffuseColor.rgb = mix(tooth, gum, chmGum) * chmAo;
\t}`;
const TONGUE_MAP = `
\tfloat chmGum = 1.0;
\tfloat chmAo = mix(0.15, 1.0, exp(-vChmDepth / 0.01));
\tdiffuseColor.rgb *= chmAo;`;
const MOUTH_ROUGH = `
\troughnessFactor = mix(roughnessFactor, 0.32, chmGum);`;
const MOUTH_SPEC = `
\tmaterial.specularColor *= chmAo * chmAo;
\tmaterial.specularColorBlended *= chmAo * chmAo;
\tmaterial.specularF90 *= chmAo * chmAo;
#ifdef USE_CLEARCOAT
\tmaterial.clearcoat *= chmAo * chmAo;
#endif`;

export function patchMouth(sh: { vertexShader: string; fragmentShader: string; uniforms: Record<string, unknown> }, u: MouthUniforms, kind: 'teeth' | 'tongue'): void {
  Object.assign(sh.uniforms, u);
  sh.vertexShader = MOUTH_VERT_DECL + sh.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>${MOUTH_VERT}`);
  sh.fragmentShader = MOUTH_FRAG_DECL + sh.fragmentShader
    .replace('#include <map_fragment>', `#include <map_fragment>${kind === 'teeth' ? TEETH_MAP : TONGUE_MAP}`)
    .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>${MOUTH_ROUGH}`)
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>${MOUTH_SPEC}`);
}

/** the incisors' front: the largest z of the teeth's vertices (model space) in a bake's positions */
export function mouthFront(position: ArrayLike<number>, teeth: Uint32Array): number {
  let z = -Infinity;
  for (let i = 0; i < teeth.length; i++) z = Math.max(z, position[3 * teeth[i] + 2]);
  return z;
}
