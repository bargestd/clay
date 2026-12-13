import * as THREE from 'three';
import { commonPars, hairBsdf } from './glsl';
import { scalpMapGlsl } from './scalpMap';
import { STRAND_PARTS } from './strandMaterial';
import { neckGlsl } from './swing';

/**
 * Mannequin skin with the scalp layer drawn in: under the cards, hair is painted
 * onto the scalp as a density of tiny strands, which hides card gaps and draws
 * fades and hairlines at any distance. Receives the deep-opacity hair shadow.
 */

const vertex = /* glsl */ `
${neckGlsl}
uniform mat4 uShadowMatrix;
attribute float aAO;
attribute vec3 aComb;    // combing direction of the hair on the skin (scalp, brows, beard)
attribute vec3 aEdit;    // x: how far painted strands stretch along it, y: ear zone (editor overlay), z: which hair grows here (0 the head's, 1 beard, 2 moustache, 3 brows, 4 sideburns)
varying vec3 vEdit;
flat varying float vPart;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vObjPos;
varying float vAO;
varying vec3 vComb;
varying vec4 vShadowCoord;
varying float vYaw;      // how far the skin here has turned about the neck (the head turning on the shoulders)
void main() {
  // The head turns on the shoulders: the skin of the neck twists between them. (What is
  // painted on the skin is read where the skin was: vObjPos.)
  vec4 wp = modelMatrix * vec4(neckSkin(position, vYaw), 1.0);
  vWorldPos = wp.xyz;
  vObjPos = position;
  vNormal = normalize(mat3(modelMatrix) * neckTurnDir(normal, vYaw));
  vAO = aAO;
  vComb = aComb;
  vEdit = aEdit;
  vPart = aEdit.z;
  vShadowCoord = uShadowMatrix * (wp + vec4(vNormal * 0.0015, 0.0));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const fragment = /* glsl */ `
${commonPars}
${hairBsdf}
${scalpMapGlsl}
uniform vec3 uSkinColor;
uniform float uSkinWarmth;   // 0 for the grey mannequin, 1 for skin: a redder turn into shadow, as light scattered under the skin gives
uniform float uSkinRoughness;
uniform vec3 uHairBase;
uniform float uHairRoughness;
uniform float uGrey;
uniform float uShadowDensitySkin;
uniform float uAmbient;
uniform int uDebug;
uniform float uOverlay;
uniform vec4 uPartColor[${STRAND_PARTS.length}];  // per part of the hair: its own colour (rgb), if it has one (a)
varying vec3 vEdit;
flat varying float vPart;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vObjPos;
varying float vAO;
varying vec3 vComb;
varying vec4 vShadowCoord;
varying float vYaw;

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

// Follicle-scale hair painted on the skin, on a jittered grid in one plane. Each follicle
// exists with probability equal to the local coverage, so fades break up into real dots
// and buzzed hair shows skin between strands. Strands are stretched along the combing
// direction; once follicles shrink below a pixel the pattern resolves to its mean.
float follicleGrid(vec2 uv, vec2 dir, float face, float cover, float cell, float len) {
  vec2 q = uv / cell;
  vec2 c = floor(q);
  vec2 f = fract(q) - 0.5;
  // Strictly below the coverage: the hash lands on exactly 0 now and then (it is quantised at
  // these magnitudes), which must not put a follicle where nothing grows.
  float present = 1.0 - step(cover, hash12(c + face * 31.7));
  vec2 jitter = vec2(hash12(c + 11.1 + face), hash12(c + 23.7 + face)) - 0.5;
  vec2 d = f - jitter * 0.45;
  float along = dot(d, dir);
  float dist = length(d - dir * along);
  float strand = smoothstep(0.3, 0.1, dist) * smoothstep(len, len * 0.7, abs(along + len * 0.4));
  float px = length(fwidth(q));
  return mix(strand * present, 0.3 * cover, smoothstep(0.35, 1.2, px));
}

// The grid lies in the plane the surface faces most; near the switch between two planes
// one hands over to the other, so no seam shows and no rings appear where a curved surface would cut
// through the layers of a grid in space.
float follicles(vec3 p, vec3 N, vec3 comb, float cover, float cell, float len) {
  vec3 an = abs(N);
  vec2 uvA, uvB, dA, dB; float faceA, faceB, wA;
  if (an.x >= an.y && an.x >= an.z) {
    uvA = p.yz; dA = comb.yz; faceA = 1.0;
    if (an.y > an.z) { uvB = p.xz; dB = comb.xz; faceB = 2.0; wA = an.x - an.y; }
    else { uvB = p.xy; dB = comb.xy; faceB = 3.0; wA = an.x - an.z; }
  } else if (an.y >= an.z) {
    uvA = p.xz; dA = comb.xz; faceA = 2.0;
    if (an.x > an.z) { uvB = p.yz; dB = comb.yz; faceB = 1.0; wA = an.y - an.x; }
    else { uvB = p.xy; dB = comb.xy; faceB = 3.0; wA = an.y - an.z; }
  } else {
    uvA = p.xy; dA = comb.xy; faceA = 3.0;
    if (an.x > an.y) { uvB = p.yz; dB = comb.yz; faceB = 1.0; wA = an.z - an.x; }
    else { uvB = p.xz; dB = comb.xz; faceB = 2.0; wA = an.z - an.y; }
  }
  // Each grid carries its share of the follicles (half each on the switch itself), so
  // the blend is no denser than the rest.
  float share = 0.5 + 0.5 * smoothstep(0.0, 0.12, wA);
  float a = follicleGrid(uvA, normalize(dA + 1e-5), faceA, cover * share, cell, len);
  float b = follicleGrid(uvB, normalize(dB + 1e-5), faceB, cover * (1.0 - share), cell, len);
  return a + b - a * b;
}

// Eyebrows, drawn hair by hair. The brow's shape is a handful of numbers (uBrowA: half
// the gap between the brows, length, half thickness, arch; uBrowB: tail drop, tilt,
// fullness, slits), so it is as sharp as the screen at any zoom.
uniform vec4 uBrowA;
uniform vec4 uBrowB;
uniform float uBrowY;
uniform float uScalpShade;  // how strongly hair is painted on the skin under the hair (0 = bare skin)
uniform float uStrandsOn;   // 1 while short hair is drawn strand by strand: none is painted under it
uniform float uStandIn;     // 1 while cards stand in for the strands: the skin under them carries the hair's tone, as a scalp texture does in a game
uniform vec3 uBrowColor;
uniform float uBrowRelax;   // 0 as they grow .. 1 straightened: lying sleek along the brow (Adam; his brushed them up) .. 2 more so
uniform float uBrowUp;      // (Adam) 0 .. 2 brushed up and out (laminated): what his uBrowRelax did
// (Adam, face.ts BrowParams) the inner edge's slant (radians, about its bottom; + its top out toward the tail)
// and roundness, the inner end's and the tail's fades (0 a hard stop .. 1 thinning over half the brow); the inner
// end's height as a share of Thickness's
uniform vec4 uBrowC;
uniform float uBrowH;

// (Adam) How far in from the inner edge across the face (m, + inside), v over the brow's lower edge, h its
// height there, h0 the inner end's: face.ts browInnerIn, the same numbers.
float browInnerIn(float ax, float v, float h, float h0) {
  float ta = tan(clamp(uBrowC.x, -1.1345, 1.1345));
  float slant = (ta < 0.0 ? -h0 * ta : 0.0) + v * ta;
  float r = max(1e-4, h * 0.5), q = v - r;
  float arc = r - sqrt(max(r * r - q * q, 0.0));
  return ax - (uBrowA.x - 0.002 / 0.6) - mix(slant, arc, clamp(uBrowC.y, 0.0, 1.0));
}

float browHash(float n) { return fract(sin(n * 127.1) * 43758.5453); }

// One family of hairs, as lines of a flow that starts steep at the inner end and lies
// down along the brow towards the tail. U: mm along the brow, V: mm across it (up is
// positive), lean: this family's extra slope. px: size of a pixel in mm.
float browHairs(float U, float V, float lean, float seed, float fullness, float px) {
  const float lam = 4.5;
  // (Adam) Relaxed brows lie sleek along the brow: the inner hairs stand less and the families meet less.
  float sleek = min(uBrowRelax, 1.0), k0 = mix(3.4, 1.6, sleek);
  lean *= 1.0 - 0.6 * sleek;
  // Brushed-up brows: every hair stands at much the same slant instead of lying along the brow.
  float k1 = 0.1 + 0.42 * uBrowUp;
  lean = mix(lean, 0.28, min(uBrowUp, 1.0));
  float e = exp(-max(U, 0.0) / lam);
  float slope = k0 * e + k1 + lean;
  // Constant along a hair: the hair's own line.
  float psi = V + k0 * lam * e - (k1 + lean) * U;
  float gradLen = sqrt(1.0 + slope * slope);
  const float pitch = 0.4;
  float line = psi / pitch + seed * 7.3;
  float id = floor(line);
  float d = abs(fract(line) - 0.5) * pitch / gradLen;
  // Each line is cut into hairs a few millimetres long, each starting where it likes.
  float arc = U + k0 * lam * (1.0 - e);
  // Straightened hairs show more of their length.
  float a = arc / mix(5.0, 7.5, min(max(uBrowRelax, uBrowUp) * 0.5, 1.0)) + browHash(id + seed * 13.0);
  float fa = fract(a);
  float present = step(browHash(id * 1.7 + floor(a) * 3.1 + seed), fullness);
  float taper = smoothstep(0.0, 0.14, fa) * smoothstep(1.0, 0.4, fa);
  float w = 0.09 * taper;
  return present * smoothstep(w + px, max(w - px, 0.0), d) * step(0.01, taper);
}

// Coverage of brow hair at an object-space point; dir is the direction the hairs lie in, body the soft shade under them.
// edge: the brows' outline there, from the scalp map (the shape as the editor made it, points and slits included).
float brows(vec3 p, float edge, out vec3 dir, out float body) {
  dir = vec3(1.0, 0.0, 0.0);
  body = 0.0;
  float ax = abs(p.x);
  float len = uBrowA.y;
  float s = (ax - uBrowA.x) / len;
  if (p.z < 0.04 || uBrowB.z <= 0.0) return 0.0;
  float sc = clamp(s, 0.0, 1.0);
  float centre = uBrowY + uBrowA.w * sin(PI * pow(sc, 0.8)) - uBrowB.x * sc * sc + uBrowB.y * (ax - uBrowA.x);
  float halfT = mix(uBrowA.z, uBrowA.z * 0.3, sc * sc) * mix(uBrowH, 1.0, smoothstep(0.0, 0.35, sc));
  float U = (ax - uBrowA.x) * 1000.0, V = (p.y - centre) * 1000.0, T = halfT * 1000.0;
  // (Adam: the ends' fades, as face.ts browFade: the hairs thin out toward the inner edge and the tail)
  float dIn = browInnerIn(ax, p.y - centre + halfT, 2.0 * halfT, 2.0 * uBrowA.z * uBrowH), dTail = uBrowA.x + len - ax;
  float full = uBrowB.z * (uBrowC.z > 0.0 ? smoothstep(0.0, uBrowC.z * 0.5 * len, dIn) : 1.0) * (uBrowC.w > 0.0 ? smoothstep(0.0, uBrowC.w * 0.5 * len, dTail) : 1.0);
  // Shape: the outline, soft-edged, where the brows are (nothing else grows between the eyes and the forehead).
  float zone = step(-0.012, p.y) * smoothstep(0.034, 0.026, abs(p.y - uBrowY - 0.004)) * step(ax, uBrowA.x + len + 0.006);
  // (The map's outline is any hair's: a lineup can bring the head's hair down beside the brows. Only what is near the brow's own band is brow.)
  float mask = smoothstep(-0.2, 1.5, edge) * zone * (1.0 - smoothstep(T + 6.0, T + 9.0, abs(V)));
  if (mask <= 0.001) return 0.0;
  float px = length(fwidth(p.xy)) * 1000.0;
  // Lower hairs lean up, upper hairs lean down, meeting along the brow's spine.
  float lower = browHairs(U, V, 0.3, 1.0, full, px) * smoothstep(0.45 * T, -0.2 * T, V);
  float upper = browHairs(U, V, -0.32, 2.0, full, px) * smoothstep(-0.45 * T, 0.2 * T, V);
  float mid = browHairs(U, V, 0.0, 3.0, full * 0.8, px);
  float hairs = 1.0 - (1.0 - lower) * (1.0 - upper) * (1.0 - mid);
  // Too far away to see a hair: the brow settles to its average tone.
  hairs = mix(hairs, 0.62 * full, smoothstep(0.1, 0.32, px));
  float slope = mix(3.4, 1.6, min(uBrowRelax, 1.0)) * exp(-max(U, 0.0) / 4.5) + 0.1 + 0.6 * uBrowUp;
  dir = normalize(vec3(sign(p.x), slope, 0.0));
  body = mask * 0.4 * full;
  return hairs * mask;
}

float ggx(float NoH, float a) {
  float a2 = a * a;
  float d = NoH * NoH * (a2 - 1.0) + 1.0;
  return a2 / (PI * d * d);
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(cameraPosition - vWorldPos);
  // Hair painted on the skin is laid out where the skin was when it was painted (N0, comb0),
  // and lit where the skin is now.
  float cy = cos(vYaw), sy = sin(vYaw);
  vec3 N0 = vec3(N.x * cy - N.z * sy, N.y, N.z * cy + N.x * sy);
  vec3 comb0 = normalize(vComb - N0 * dot(vComb, N0) + 1e-5);
  vec3 comb = vec3(comb0.x * cy + comb0.z * sy, comb0.y, comb0.z * cy - comb0.x * sy);

  // Hair on the skin, read per pixel: the outline as a soft edge, and the coverage inside it.
  vec4 sm = scalpMap(vObjPos);
  float cover = clamp(sm.z, 0.0, 1.0) * scalpEdge(sm.x);
  // A soft tone under the strands (hides card gaps where hair is dense) plus follicles.
  // follicles() takes derivatives, so it is always evaluated (never inside a branch).
  // Brows and moustaches are painted as longer, finer strands (vEdit.x).
  float fine = smoothstep(0.7, 1.3, vEdit.x);
  // Under full, long hair the scalp sits in its shade and reads as hair; under a crop, skin shows between the strands.
  float tone = mix(mix(0.55, 0.95, smoothstep(0.8, 1.0, cover)), 0.35, fine);
  // A beard or the hair of a parted section is drawn in strands lying on the skin: solid underneath.
  tone = mix(tone, 0.97, smoothstep(0.5, 0.7, vEdit.x) * (1.0 - fine));
  float hair = clamp(cover * cover * tone * uScalpShade + follicles(vObjPos, N0, comb0, cover, mix(0.00045, 0.0003, fine), vEdit.x) * 1.25 * (1.0 - uStrandsOn * smoothstep(0.00002, 0.0001, sm.y)), 0.0, 1.0);
  // Under cards that stand in for strands, the skin carries the tone the strands gave it: as much as
  // there are hairs, and more the longer they are (up to a few millimetres, when they hide the skin).
  // (Brows and a moustache are fine hair with skin between: less.)
  hair = max(hair, uStandIn * mix(mix(0.6, 0.92, smoothstep(0.004, 0.009, sm.y)), 0.12, fine) * sm.w * scalpEdge(sm.x) * smoothstep(0.0002, 0.0035, sm.y));
  vec3 hairAlbedo = pow(dyed(uHairBase, 0.0, vObjPos.y), vec3(0.7)) * 0.75;
  // Hair painted under a beard, a moustache or a sideburn with a colour of its own is that colour.
  if (vPart > 0.5) {
    vec4 own = uPartColor[int(vPart + 0.5) - 1];
    hairAlbedo = mix(hairAlbedo, pow(own.rgb, vec3(0.7)) * 0.75, own.a);
  }
  // Greying hair is greying at the scalp too.
  hairAlbedo = mix(hairAlbedo, vec3(0.46, 0.45, 0.43), uGrey * 0.75);
  vec3 albedo = mix(uSkinColor, hairAlbedo, hair);
  vec3 browDir;
  float browBody;
  float brow = brows(vObjPos, sm.x, browDir, browBody);
  albedo = mix(albedo, uBrowColor * 1.4, browBody);
  albedo = mix(albedo, uBrowColor, brow);
  if (brow > hair) {
    comb = normalize(browDir - N * dot(browDir, N) + 1e-5);
    hair = brow * 0.7;
  }

  float shadow = shadowTransmittance(vShadowCoord, uShadowDensitySkin, 0.0015, 6.0);
  vec3 color = vec3(0.0);
  float rough = mix(uSkinRoughness, 0.75, hair);
  for (int i = 0; i < LIGHT_COUNT; i++) {
    vec3 L = uLightDir[i];
    float NoL = dot(N, L);
    // Wrapped diffuse with a warm terminator stands in for subsurface scattering.
    vec3 wrap = mix(vec3(0.32, 0.2, 0.16), vec3(0.4, 0.22, 0.17), uSkinWarmth) * (1.0 - hair);
    vec3 diffuse = clamp((vec3(NoL) + wrap) / (1.0 + wrap), 0.0, 1.0);
    vec3 H = normalize(L + V);
    float NoH = max(dot(N, H), 0.0);
    float F = 0.028 + 0.972 * pow5(1.0 - max(dot(V, H), 0.0));
    float spec = ggx(NoH, rough * rough) * F * max(NoL, 0.0) * 0.25 * (1.0 - 0.5 * rough);
    float sh = i == 0 ? shadow : 1.0;
    vec3 lit = albedo * diffuse / PI + vec3(spec) * (1.0 - hair * 0.8);
    // Painted hair also gets an anisotropic sheen along the comb direction.
    if (hair > 0.01) {
      lit += hairShading(L, V, comb, N, dyed(uHairBase, 0.0, vObjPos.y), uHairRoughness, 0.5, 0.0, sh, 0.1) * hair * 0.5 * max(NoL + 0.2, 0.0);
    }
    color += lit * uLightColor[i] * sh;
  }
  color += albedo * hemisphere(N) * vAO * uAmbient * 0.6;
  color *= mix(1.0, vAO, 0.5);

  // Editor overlay: where hair grows (amber), the ear zones (blue), the outline (bright line).
  float h = sm.x - 0.3;
  float line = 1.0 - smoothstep(0.8, 2.0, abs(h) / max(fwidth(h), 1e-6));
  if (uOverlay > 0.0) {
    vec3 tint = mix(color, vec3(0.9, 0.55, 0.18), 0.4 * scalpEdge(sm.x));
    tint = mix(tint, vec3(0.2, 0.5, 1.0), 0.55 * vEdit.y);
    tint = mix(tint, vec3(1.0, 0.92, 0.6), line);
    color = mix(color, tint, uOverlay);
  }

  if (uDebug == 7) color = vec3(shadow);
  else if (uDebug == 5) color = vec3(vAO);

  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

/** Depth-only material for the head in the shadow pass: its neck twists as the shaded head's does. */
export function createHeadDepthMaterial(shared: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'HeadShadowDepth',
    vertexShader: /* glsl */ `
      ${neckGlsl}
      void main() {
        float yaw;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(neckSkin(position, yaw), 1.0);
      }`,
    fragmentShader: /* glsl */ `
      void main() {
        gl_FragColor = vec4(1.0);
      }`,
    uniforms: { uTurn: shared.uTurn },
    colorWrite: false,
  });
}

export function createHeadMaterial(shared: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'MannequinSkin',
    vertexShader: vertex,
    fragmentShader: fragment,
    uniforms: {
      ...shared,
      uSkinColor: { value: new THREE.Vector3(0.36, 0.4, 0.44) },
      uSkinWarmth: { value: 0 },
      uBrowA: { value: new THREE.Vector4(0.012, 0.046, 0.0052, 0.0062) },
      uBrowB: { value: new THREE.Vector4(0.0035, 0, 0.9, 0) },
      uBrowY: { value: 0.0135 },
      uStrandsOn: { value: 0 },
      uStandIn: { value: 0 },
      uBrowColor: { value: new THREE.Vector3(0.03, 0.02, 0.015) },
      uBrowRelax: { value: 0 },
      uBrowUp: { value: 0 },
      uBrowC: { value: new THREE.Vector4(0, 0, 0, 0) },
      uBrowH: { value: 1 },
      uSkinRoughness: { value: 0.55 },
      uShadowDensitySkin: { value: 110 },
      uOverlay: { value: 0 },
    },
  });
}
