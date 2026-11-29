import * as THREE from 'three';
import { commonPars, hairBsdf } from './glsl';
import { scalpMapGlsl } from './scalpMap';
import { swingGlsl } from './swing';

/**
 * The body of a hair mass: the opaque, lumpy volume under an afro's coiling strands.
 * It is shaded as hair seen from too far in to make out a strand: a fine curl grain
 * that fades with distance, dark in its hollows, matte.
 */

const vertex = /* glsl */ `
${swingGlsl}
uniform mat4 uShadowMatrix;
attribute vec3 aComb;
attribute vec3 aRoot;
attribute float aLen;
attribute float aAO;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vObjPos;
varying vec3 vMapPos;
varying float vOwn;
varying float vLift;
varying vec3 vComb;
varying float vAO;
varying vec4 vShadowCoord;
void main() {
  vMapPos = aRoot;
  vLift = distance(position, aRoot);
  vOwn = step(0.0, aLen);
  // Gravity: the body leans about the scalp under it, as far as hair that stands this tall gives way.
  vec3 p = position, nrm = normal;
  float share = massSwing(vLift);
  if (swings(share)) {
    float turn = uSwing.w * share, yaw;
    p = swingPoint(p, position - aRoot, turn, share, neckShare(aRoot), yaw);
    nrm = swingTurn(neckTurnDir(nrm, yaw), turn);
  }
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorldPos = wp.xyz;
  vObjPos = position;
  vNormal = normalize(mat3(modelMatrix) * nrm);
  vComb = aComb;
  vAO = aAO;
  vShadowCoord = uShadowMatrix * (wp + vec4(vNormal * 0.002, 0.0));
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const fragment = /* glsl */ `
${commonPars}
${hairBsdf}
${scalpMapGlsl}
uniform vec3 uHairBase;
uniform float uHairRoughness;
uniform float uShadowDensity;
uniform float uAmbient;
uniform float uClumpSize;
uniform float uShellClump;
varying vec3 vWorldPos;
varying vec3 vNormal;
varying vec3 vObjPos;
varying vec3 vMapPos;
varying float vOwn;
varying float vLift;
varying vec3 vComb;
varying float vAO;
varying vec4 vShadowCoord;

float massHash(vec2 c) {
  vec3 p3 = fract(vec3(c.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}
float massNoise(vec2 x) {
  vec2 i = floor(x), u = fract(x);
  u = u * u * (3.0 - 2.0 * u);
  return mix(mix(massHash(i), massHash(i + vec2(1.0, 0.0)), u.x), mix(massHash(i + vec2(0.0, 1.0)), massHash(i + vec2(1.0, 1.0)), u.x), u.y);
}

void main() {
  // Low down, the body ends exactly on the hair's outline, whatever its mesh does there. Higher up it
  // is the underside of the hair, which must stay closed (or one sees into it behind the ears).
  if (vOwn < 0.5 && vLift < 0.004 && scalpMap(vMapPos).x < 0.25) discard;
  vec3 p = vObjPos;
  float clump = clamp(0.5 + 0.5 * scalpNoise(p / uClumpSize) + 0.22 * scalpNoise(p / (uClumpSize * 0.37)), 0.0, 1.2);
  vec3 N = bumpNormal(normalize(vNormal), p, clump * uClumpSize, 0.9 * uShellClump);
  vec3 V = normalize(cameraPosition - vWorldPos);
  // Curl grain: two scales of noise multiplied, which leaves small bright knots on dark.
  float grain = 0.65 + 1.4 * massNoise(vec2(p.x * 700.0 + p.y * 310.0, p.z * 700.0 - p.y * 420.0))
                             * massNoise(vec2(p.x * 260.0 - p.z * 90.0, p.y * 260.0 + p.z * 120.0));
  float foot = length(fwidth(p));
  grain = mix(1.0, grain, 1.0 - smoothstep(0.0008, 0.003, foot));
  // Roots and hollows are dark: the mass is seen through the coat that grows on it.
  vec3 base = dyed(uHairBase, 0.5, vWorldPos.y) * 0.62 * grain * clamp(1.3 * vAO - 0.3, 0.15, 1.0) * mix(1.0, 0.22 + 0.95 * clump * sqrt(clump), uShellClump);
  vec3 T = normalize(N * 0.8 + normalize(vComb + 1e-4) * 0.35);
  float shadow = shadowTransmittance(vShadowCoord, uShadowDensity, 0.002, 2.5);
  vec3 color = vec3(0.0);
  vec3 soft = pow(base, vec3(0.45)) * 0.4 * uSoftness;
  for (int i = 0; i < LIGHT_COUNT; i++) {
    float sh = i == 0 ? shadow : vAO;
    float wrap = clamp((dot(N, uLightDir[i]) + 0.35) / 1.35, 0.0, 1.0);
    color += hairShading(uLightDir[i], V, T, N, base, uHairRoughness, 0.35, 0.75, sh, 0.1) * uLightColor[i] * sh
           * clamp(dot(N, uLightDir[i]) + 0.6, 0.0, 1.0);
    color += soft * wrap * uLightColor[i] * (i == 0 ? shadow : 1.0) * vAO / PI;
  }
  color += hemisphere(N) * (sqrt(base) * 0.3 + base * 0.5) * vAO * uAmbient;
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export function createMassMaterial(shared: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({ name: 'HairMass', vertexShader: vertex, fragmentShader: fragment, uniforms: { ...shared }, side: THREE.DoubleSide });
}

/** GLSL: the body's vertex after gravity's turn (reads position and aRoot). */
const massPoint = /* glsl */ `
${swingGlsl}
attribute vec3 aRoot;
vec3 massPoint() {
  float share = massSwing(distance(position, aRoot)), yaw;
  return swings(share) ? swingPoint(position, position - aRoot, uSwing.w * share, share, neckShare(aRoot), yaw) : position;
}
`;

/**
 * The body in one plain colour or for its depth alone (the shadow map, the cards view): it
 * moves with gravity as the shaded body does. `color` null draws depth only.
 */
export function createMassPlainMaterial(shared: Record<string, THREE.IUniform>, color: number | null, wireframe = false): THREE.ShaderMaterial {
  const m = new THREE.ShaderMaterial({
    name: color === null ? 'HairMassDepth' : 'HairMassPlain',
    vertexShader: /* glsl */ `
      ${massPoint}
      void main() {
        gl_Position = projectionMatrix * modelViewMatrix * vec4(massPoint(), 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      void main() {
        gl_FragColor = vec4(uColor, 1.0);
        #include <colorspace_fragment>
      }`,
    uniforms: { ...shared, uColor: { value: new THREE.Color(color ?? 0) } },
    side: THREE.DoubleSide,
    wireframe,
  });
  if (color === null) m.colorWrite = false;
  return m;
}
