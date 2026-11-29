/**
 * Shared GLSL. Lighting is a fixed studio rig of three directional lights (key,
 * fill, rim) plus a sky/ground ambient, identical for hair, shells and skin so the
 * materials sit together. The key light casts the deep-opacity hair shadow.
 */

export const LIGHT_COUNT = 3;

export const commonPars = /* glsl */ `
#define PI 3.14159265359
#define LIGHT_COUNT ${LIGHT_COUNT}

uniform vec3 uLightDir[LIGHT_COUNT];   // unit, towards the light (world)
uniform vec3 uLightColor[LIGHT_COUNT]; // linear radiance
uniform vec3 uSkyColor;
uniform vec3 uGroundColor;
uniform vec3 uUp;                      // the room's "up", in the head's own space

uniform sampler2D uShadowMap;   // light-space depth of head + hair (key light)
uniform vec2 uShadowTexel;
uniform float uShadowRange;     // metres covered by the light camera's depth range
uniform float uShadowEnabled;

float pow5(float x) { float x2 = x * x; return x2 * x2 * x; }

// Dyed hair. uDye: x amount, y where along a strand the dye starts (0 root .. 1 tip),
// z height on the head above which hair is dyed (m), w softness of the edge along the strand.
uniform vec3 uDyeColor;
uniform vec4 uDye;
vec3 dyed(vec3 base, float t, float y) {
  float w = uDye.x * smoothstep(uDye.y - uDye.w, uDye.y + uDye.w, t) * smoothstep(uDye.z - 0.01, uDye.z + 0.01, y);
  return mix(base, uDyeColor, w);
}

vec3 hemisphere(vec3 n) {
  return mix(uGroundColor, uSkyColor, 0.5 + 0.5 * dot(n, uUp));
}

/**
 * Deep-opacity style transmittance from a single depth map: the light reaching a
 * point decays with the distance travelled behind the first occluder.
 * density is in 1/m (hair ≈ 100–200, skin under hair a lot more).
 */
float shadowTransmittance(vec4 sc, float density, float bias, float radius) {
  if (uShadowEnabled < 0.5) return 1.0;
  vec3 c = sc.xyz / sc.w;
  if (c.x < 0.0 || c.x > 1.0 || c.y < 0.0 || c.y > 1.0 || c.z > 1.0) return 1.0;
  // 8-tap Poisson disc; radius in texels.
  const vec2 taps[8] = vec2[8](
    vec2(-0.613, 0.617), vec2(0.170, -0.040), vec2(-0.299, -0.792), vec2(0.645, 0.493),
    vec2(-0.651, -0.198), vec2(0.421, -0.633), vec2(0.093, 0.898), vec2(0.912, -0.112));
  float sum = 0.0;
  for (int i = 0; i < 8; i++) {
    float occ = texture2D(uShadowMap, c.xy + taps[i] * uShadowTexel * radius).r;
    float behind = max(0.0, (c.z - occ) * uShadowRange - bias);
    sum += exp(-density * behind);
  }
  return sum / 8.0;
}
`;

/**
 * Marschner hair BSDF, after Karis 2016 ("Physically Based Hair Shading in Unreal"):
 * the R (surface reflection), TT (transmission) and TRT (internal reflection)
 * lobes with logistic-free closed-form approximations, plus the soft multiple-
 * scattering diffuse term. T is the strand tangent, N the volume normal.
 */
export const hairBsdf = /* glsl */ `
float hairG(float B, float theta) {
  return exp(-0.5 * theta * theta / (B * B)) / (2.50662827 * B);
}

float hairF(float cosTheta) {
  const float F0 = 0.04652; // ((1 - 1.55) / (1 + 1.55))^2
  return F0 + (1.0 - F0) * pow5(1.0 - cosTheta);
}

// 0 = glossy fibres with defined highlights; 1 = matte and soft: coily hair scatters
// light in every direction, so its highlights spread into an even, velvety glow.
uniform float uSoftness;

vec3 hairShading(vec3 L, vec3 V, vec3 T, vec3 N, vec3 base, float roughness, float specular,
                 float scatter, float shadow, float area) {
  // Soft hair still catches the light on every coil: the highlight is broader and dimmer, not gone.
  roughness = mix(roughness, max(roughness, 0.62), uSoftness);
  specular *= 1.0 - 0.4 * uSoftness;
  area += 0.12 * uSoftness;
  float VoL = dot(V, L);
  float sinThetaL = clamp(dot(T, L), -1.0, 1.0);
  float sinThetaV = clamp(dot(T, V), -1.0, 1.0);
  float cosThetaD = cos(0.5 * abs(asin(sinThetaV) - asin(sinThetaL)));
  vec3 Lp = L - sinThetaL * T;
  vec3 Vp = V - sinThetaV * T;
  float cosPhi = dot(Lp, Vp) * inversesqrt(dot(Lp, Lp) * dot(Vp, Vp) + 1e-4);
  float cosHalfPhi = sqrt(clamp(0.5 + 0.5 * cosPhi, 0.0, 1.0));
  float nPrime = 1.19 / cosThetaD + 0.36 * cosThetaD;
  const float shift = 0.035;
  float r2 = roughness * roughness;
  vec3 S = vec3(0.0);

  // R
  {
    float a = -2.0 * shift;
    float sa = sin(a), ca = cos(a);
    float sh = 2.0 * sa * (ca * cosHalfPhi * sqrt(1.0 - sinThetaV * sinThetaV) + sa * sinThetaV);
    float Mp = hairG((area + r2) * 1.41421356 * cosHalfPhi, sinThetaL + sinThetaV - sh);
    float Np = 0.25 * cosHalfPhi;
    float Fp = hairF(sqrt(clamp(0.5 + 0.5 * VoL, 0.0, 1.0)));
    S += vec3(specular * Mp * Np * Fp);
  }
  // TT
  {
    float Mp = hairG(area + r2 * 0.5, sinThetaL + sinThetaV - shift);
    float a = 1.0 / nPrime;
    float h = cosHalfPhi * (1.0 + a * (0.6 - 0.8 * cosPhi));
    float f = hairF(cosThetaD * sqrt(clamp(1.0 - h * h, 0.0, 1.0)));
    float Fp = (1.0 - f) * (1.0 - f);
    vec3 Tp = pow(base, vec3(0.5 * sqrt(clamp(1.0 - h * h * a * a, 0.0, 1.0)) / cosThetaD));
    float Np = exp(-3.65 * cosPhi - 3.98);
    S += Mp * Np * Fp * Tp;
  }
  // TRT
  {
    float Mp = hairG(area + r2 * 2.0, sinThetaL + sinThetaV - 4.0 * shift);
    float f = hairF(cosThetaD * 0.5);
    float Fp = (1.0 - f) * (1.0 - f) * f;
    vec3 Tp = pow(base, vec3(0.8 / cosThetaD));
    float Np = exp(17.0 * cosPhi - 16.78);
    S += Mp * Np * Fp * Tp;
  }
  // Multiple scattering (soft Kajiya-Kay style diffuse, tinted deeper in shadow).
  {
    float kajiya = 1.0 - abs(dot(T, L));
    vec3 fakeN = normalize(V - T * dot(V, T));
    vec3 Nd = normalize(mix(fakeN, N, 0.6));
    float wrapNoL = clamp((dot(Nd, L) + 1.0) * 0.25, 0.0, 1.0);
    // Soft hair is lit by its volume's shape more than by each fibre's direction.
    float softNoL = clamp((dot(N, L) + 0.55) / 1.55, 0.0, 1.0) * 0.62;
    float diffuse = (1.0 / PI) * mix(mix(wrapNoL, kajiya, 0.33), softNoL, uSoftness) * scatter * (1.0 + 0.5 * uSoftness);
    float luma = dot(base, vec3(0.2126, 0.7152, 0.0722));
    // Deeper in shadow the scattered light is more saturated (it has crossed more fibres);
    // toned down, since card hair is "deep" almost everywhere.
    vec3 tint = pow(base / max(luma, 1e-4), vec3((1.0 - shadow) * 0.35));
    // Karis uses sqrt(base); a slightly higher power keeps dark hair from reading washed out on cards.
    // Light that has bounced between many coiled fibres comes back much lighter than one dark fibre returns it.
    S += mix(pow(base, vec3(0.7)), pow(base, vec3(0.42)) * 0.85, uSoftness) * diffuse * tint;
  }
  return S;
}
`;
