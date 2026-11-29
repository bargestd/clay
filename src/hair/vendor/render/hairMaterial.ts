import * as THREE from 'three';
import { commonPars, hairBsdf } from './glsl';
import type { LightRig } from './lights';
import { swingGlsl } from './swing';

/**
 * Hair-card material. The same program runs two passes:
 *  - pass 0, opaque: alpha-tested (alpha-to-coverage under MSAA), depth write, drawn
 *    front-to-back so early-z rejects hidden cards;
 *  - pass 1, blended: everything the cut-out missed (soft strand ends, sparse
 *    flyaways), depth test LESS against pass 0 and no depth write, cards drawn
 *    back-to-front using pre-sorted index orders.
 * Both passes compile to one program (pass is a uniform), so depth values match
 * exactly and the blend pass never double-draws what pass 0 covered.
 */

const vertex = /* glsl */ `
${swingGlsl}
uniform mat4 uShadowMatrix;
uniform float uTime;
uniform vec3 uWind;

attribute vec4 hNormal;
attribute vec4 hTangent;
attribute vec4 hData;
attribute vec4 hSwing;  // gravity: xyz the arm the line of the vertex's strand swings on (over SWING_ARM metres), w the share of gravity's turn it takes
attribute vec4 hHeld;   // the same while the head holds the hair up
attribute vec4 hRide;   // xyz where the vertex sits from that line (over SWING_RIDE metres), w half of how much further the strand's own direction turns
attribute float hRest;  // how far the vertex stays with the shoulders when the head turns on them, 0..1
#ifdef STAND_IN
attribute vec4 hTint;   // a colour of the card's own (rgb, as square roots); a: 0 a coil card, 0.5 short hair in the hair's colour, 1 short hair in this colour
varying vec4 vTint;
#endif

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vN;
varying vec3 vT;
varying vec4 vData;
varying vec4 vShadowCoord;
varying float vHeadY;

void main() {
#ifdef STAND_IN
  vTint = hTint;
#endif
  vec3 p = position;
  vec3 nrm = hNormal.xyz, tng = hTangent.xyz;
  // Gravity: the head has tipped, and hair that hangs follows "down". And the head's turn on
  // the shoulders: hair that rests on them stays there, loose hair is slow to follow.
  if (swings(hSwing.w)) {
    float own, yaw;
    p = swingCard(p, hSwing, hHeld, hRide, hRest, own, yaw);
    nrm = swingTurn(neckTurnDir(nrm, yaw), own);
    tng = swingTurn(neckTurnDir(tng, yaw), own);
  }
  float s = hData.x;
  // Wind: tips sway most; each card gets its own phase.
  float ph = hData.y * 6.2831853 + uTime * 2.3;
  float gust = 0.6 + 0.4 * sin(uTime * 0.7 + position.x * 9.0);
  p += uWind * (sin(ph) * 0.65 + sin(ph * 2.37 + 1.3) * 0.35) * s * s * gust;
  vec4 wp = modelMatrix * vec4(p, 1.0);
  vWorldPos = wp.xyz;
  vN = normalize(mat3(modelMatrix) * nrm);
  vT = normalize(mat3(modelMatrix) * tng);
  // Height on the head, as the hair was grown (dye by height stays where it was put).
  vHeadY = position.y;
  vUv = uv;
  vData = hData;
  vShadowCoord = uShadowMatrix * wp;
  gl_Position = projectionMatrix * viewMatrix * wp;
}
`;

const fragment = /* glsl */ `
${commonPars}
${hairBsdf}

uniform sampler2D uMask;   // R alpha, G root-to-tip, B strand id
uniform sampler2D uFlow;   // RG strand direction, B ambient occlusion
uniform float uAtlasSize;
uniform int uPass;
uniform float uCutoff;
uniform float uMipScale;
uniform vec3 uBaseColor;
uniform float uRoughness;
uniform float uSpecular;
uniform float uScatter;
uniform float uGrey;
uniform float uShadowDensity;
uniform float uAmbient;
uniform int uDebug;

varying vec2 vUv;
varying vec3 vWorldPos;
varying vec3 vN;
varying vec3 vT;
varying vec4 vData;
varying vec4 vShadowCoord;
varying float vHeadY;
#ifdef STAND_IN
varying vec4 vTint;
#endif

float mipLevel(vec2 uv) {
  vec2 dx = dFdx(uv * uAtlasSize), dy = dFdy(uv * uAtlasSize);
  return max(0.0, 0.5 * log2(max(dot(dx, dx), dot(dy, dy))));
}

void main() {
  vec3 mask = texture2D(uMask, vUv).rgb;
  // Mip-mapped alpha loses coverage with distance; scale it back up so cards
  // don't thin out into a translucent mush at LOD distances.
  float alpha = mask.r * (1.0 + mipLevel(vUv) * uMipScale);
  // Cards that map only part of a strip cut through strands at their root: fade it.
  alpha *= smoothstep(0.0, 0.14, vData.x);

#ifdef STAND_IN
  // Short hair is fine and soft-edged: all of it is blended (as its strands are), none cut out.
  if (uPass == 0 && vTint.a > 0.25) discard;
  // (Its card shows a part of a lock: the hairs at its sides fade out rather than end at a straight cut.)
  alpha *= mix(1.0, smoothstep(0.0, 0.16, vData.w) * smoothstep(1.0, 0.84, vData.w), step(0.25, vTint.a));
#endif
  if (uPass == 0) {
    // Sharpen around the cut-off: a crisp, anti-aliased edge via alpha-to-coverage.
    alpha = (alpha - uCutoff) / max(fwidth(alpha), 1e-4) + 0.5;
    if (alpha <= 0.0) discard;
    alpha = clamp(alpha, 0.0, 1.0);
  } else {
    if (alpha < 0.02) discard;
    alpha = min(alpha, 1.0);
  }

  vec3 flow = texture2D(uFlow, vUv).rgb;
  float strandId = mask.b;
  // Along the card, not the strip: a strip repeated along a rope or a curl must not band.
  float rootToTip = vData.x;

  // Volume normal: both faces of a card shade as part of the same hair mass.
  vec3 N = normalize(vN);
  vec3 T0 = normalize(vT);
  vec3 B = normalize(cross(N, T0));
  // Flow map bends the tangent inside the card (curls, waves, stray strands).
  vec2 fd = flow.rg * 2.0 - 1.0;
  vec3 T = normalize(T0 * max(fd.y, 0.05) + B * fd.x);
  // Per-strand tilt towards the normal shifts each strand's highlight a little,
  // which breaks the single "plastic" band of card-based hair.
  T = normalize(T + N * ((strandId - 0.5) * 0.55 + (vData.y - 0.5) * 0.12));
  // Rounder look across the card: bend the volume normal towards the card edges.
  N = normalize(N + B * (vData.w - 0.5) * 0.25);

  vec3 V = normalize(cameraPosition - vWorldPos);

  // Per-strand colour variation, unpigmented strands, and lighter tips.
  vec3 own = uBaseColor;
#ifdef STAND_IN
  // A beard, a moustache or the brows may have a colour of their own.
  own = mix(own, vTint.rgb * vTint.rgb, step(0.75, vTint.a));
#endif
  vec3 base = dyed(own, vData.x, vHeadY) * mix(0.72, 1.22, strandId);
  float greyPick = step(fract(strandId * 7.137 + 0.31), uGrey);
  base = mix(base, vec3(0.72, 0.7, 0.66), greyPick);
  base = mix(base, pow(base, vec3(0.85)), rootToTip);
  base = clamp(base, 0.0005, 0.98);

  float ao = mix(1.0, vData.z, 0.8) * mix(1.0, flow.b, 0.85);

  vec3 color = vec3(0.0);
  float keyShadow = shadowTransmittance(vShadowCoord, uShadowDensity, 0.0025, 1.8);
  for (int i = 0; i < LIGHT_COUNT; i++) {
    vec3 L = uLightDir[i];
    // Only the key light has a shadow map; fill and rim are attenuated by volume occlusion
    // but shade as unshadowed light (no extra multiple-scattering saturation).
    float sh = i == 0 ? keyShadow : 1.0;
    float occ = i == 0 ? keyShadow : mix(0.4, 1.0, ao);
#ifdef STAND_IN
    // Short hair and coils stand in each other's shade whichever way the light comes (their strands do).
    if (i == 0) occ *= mix(1.0, ao, 0.75);
#endif
    vec3 S = hairShading(L, V, T, N, base, uRoughness, uSpecular, uScatter, sh, 0.0);
    color += S * uLightColor[i] * occ;
#ifdef STAND_IN
    // Short and coily hair is lit as a surface as well, as its strands are: light scatters
    // between the fibres and comes back out lighter than one dark fibre would return it.
    float wrap = clamp((dot(N, L) + 0.35) / 1.35, 0.0, 1.0);
    color += pow(base, vec3(0.45)) * 0.33 * uSoftness * wrap * uLightColor[i] * (i == 0 ? keyShadow : 1.0) * ao / PI;
#endif
  }
  // Ambient: hemisphere irradiance on the hair mass plus a soft sky sheen.
  vec3 sky = uUp;
  vec3 env = hemisphere(N);
  vec3 sheen = hairShading(sky, V, T, N, base, uRoughness, uSpecular, uScatter, 1.0, 0.15) * uSkyColor * 1.5;
  color += (env * pow(base, vec3(0.75)) * 0.7 + sheen) * ao * uAmbient;

  if (uDebug == 1) color = vec3(alpha);
  else if (uDebug == 2) color = vec3(rootToTip);
  else if (uDebug == 3) color = vec3(strandId);
  else if (uDebug == 4) color = vec3(flow.rg, 0.5);
  else if (uDebug == 5) color = vec3(ao);
  else if (uDebug == 6) color = T * 0.5 + 0.5;
  else if (uDebug == 7) color = vec3(keyShadow);
  else if (uDebug == 8) color = vec3(fract(vData.y * 13.0), fract(vData.y * 7.0), fract(vData.y * 3.0));

  gl_FragColor = vec4(color, alpha);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

export interface HairMaterialSet {
  opaque: THREE.ShaderMaterial;
  blend: THREE.ShaderMaterial;
  uniforms: Record<string, THREE.IUniform>;
}

export function createHairMaterials(mask: THREE.Texture, flow: THREE.Texture, rig: LightRig): HairMaterialSet {
  const shared: Record<string, THREE.IUniform> = {
    ...rig.uniforms,
    uMask: { value: mask },
    uFlow: { value: flow },
    uAtlasSize: { value: (mask.image as { width?: number })?.width ?? 2048 },
    uCutoff: { value: 0.5 },
    uMipScale: { value: 0.25 },
    uBaseColor: { value: new THREE.Vector3(0.1, 0.06, 0.03) },
    uRoughness: { value: 0.32 },
    uSpecular: { value: 0.5 },
    uScatter: { value: 0.75 },
    uSoftness: { value: 0.2 },
    uGrey: { value: 0 },
    uDyeColor: { value: new THREE.Vector3(0.6, 0.4, 0.15) },
    uDye: { value: new THREE.Vector4(0, 0.5, -1, 0.12) },
    uScalpShade: { value: 1 },
    uShadowDensity: { value: 140 },
    uAmbient: { value: 1 },
    uDebug: { value: 0 },
    uTime: { value: 0 },
    uWind: { value: new THREE.Vector3() },
  };
  const make = (pass: number) => {
    const m = new THREE.ShaderMaterial({
      name: pass === 0 ? 'HairOpaque' : 'HairBlend',
      vertexShader: vertex,
      fragmentShader: fragment,
      // Uniform objects are shared, so one update drives both passes.
      uniforms: { ...shared, uPass: { value: pass } },
      side: THREE.DoubleSide,
    });
    if (pass === 0) {
      m.alphaToCoverage = true;
    } else {
      m.transparent = true;
      m.depthWrite = false;
      m.depthFunc = THREE.LessDepth;
      m.blending = THREE.NormalBlending;
    }
    return m;
  };
  return { opaque: make(0), blend: make(1), uniforms: shared };
}

/**
 * The same two passes for the cards that stand in for strands and coat layers (short hair,
 * the face's hair, the coils of an afro): they read every setting from the same uniforms,
 * carry a colour per vertex, and are lit softly as the strands they stand in for are.
 */
export function createStandInMaterials(of: HairMaterialSet): { opaque: THREE.ShaderMaterial; blend: THREE.ShaderMaterial } {
  const make = (from: THREE.ShaderMaterial, pass: number) => {
    const m = new THREE.ShaderMaterial({
      name: pass === 0 ? 'StandInOpaque' : 'StandInBlend',
      vertexShader: from.vertexShader,
      fragmentShader: from.fragmentShader,
      defines: { STAND_IN: '' },
      uniforms: { ...from.uniforms, uPass: { value: pass } },
      side: THREE.DoubleSide,
    });
    m.alphaToCoverage = from.alphaToCoverage;
    m.transparent = from.transparent;
    m.depthWrite = from.depthWrite;
    m.depthFunc = from.depthFunc;
    m.blending = from.blending;
    return m;
  };
  return { opaque: make(of.opaque, 0), blend: make(of.blend, 1) };
}

/** Depth-only material for the shadow pass: alpha-tested against the strand mask. */
export function createHairDepthMaterial(mask: THREE.Texture, uniforms: Record<string, THREE.IUniform>): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    name: 'HairShadowDepth',
    vertexShader: /* glsl */ `
      ${swingGlsl}
      uniform float uTime;
      uniform vec3 uWind;
      attribute vec4 hData;
      attribute vec4 hSwing;
      attribute vec4 hHeld;
      attribute vec4 hRide;
      attribute float hRest;
      varying vec2 vUv;
      void main() {
        vec3 p = position;
        float own, yaw;
        if (swings(hSwing.w)) p = swingCard(p, hSwing, hHeld, hRide, hRest, own, yaw);
        float s = hData.x;
        float ph = hData.y * 6.2831853 + uTime * 2.3;
        float gust = 0.6 + 0.4 * sin(uTime * 0.7 + position.x * 9.0);
        p += uWind * (sin(ph) * 0.65 + sin(ph * 2.37 + 1.3) * 0.35) * s * s * gust;
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform sampler2D uMask;
      varying vec2 vUv;
      void main() {
        if (texture2D(uMask, vUv).r < 0.35) discard;
        gl_FragColor = vec4(1.0);
      }`,
    uniforms: {
      uMask: { value: mask }, uTime: uniforms.uTime, uWind: uniforms.uWind,
      uSwing: uniforms.uSwing, uHang: uniforms.uHang, uSwingHold: uniforms.uSwingHold, uSwingFree: uniforms.uSwingFree, uTurn: uniforms.uTurn, uHeadField: uniforms.uHeadField, uFieldMin: uniforms.uFieldMin, uFieldInv: uniforms.uFieldInv,
    },
    side: THREE.DoubleSide,
    colorWrite: false,
  });
}
