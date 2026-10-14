/* Post chain — god rays, composite, bloom pyramid, auto-exposure, tonemap. */

/* -------------------------------------------------------------- god rays -- */
/* Radial occlusion sweep at quarter resolution — the result is very low
   frequency, so it upsamples for free. */
export const godrays = `
uniform sampler2D uClouds;
uniform vec2  uSunScreen;
uniform float uSunFront;
uniform float uGodSharpness;
uniform float uGodExtinction;
uniform float uGodMaxDistance;
varying vec2 vUv;

void main() {
  if (uSunFront < 0.5) { gl_FragColor = vec4(0.0); return; }

  vec2 delta = uSunScreen - vUv;
  float len = length(delta);
  if (len > uGodMaxDistance) { gl_FragColor = vec4(0.0); return; }

  delta /= float(GODRAY_STEPS);
  vec2 c = vUv;
  float illum = 1.0;
  float acc = 0.0;
  for (int i = 0; i < GODRAY_STEPS; i++) {
    c += delta;
    acc += textureLod(uClouds, clamp(c, vec2(0.0), vec2(1.0)), 0.0).a * illum;
    illum *= (1.0 - uGodExtinction * 0.04);
  }
  acc /= float(GODRAY_STEPS);

  float falloff = pow(saturate1(1.0 - len / uGodMaxDistance), max(uGodSharpness, 0.1) * 0.35);
  gl_FragColor = vec4(vec3(acc * falloff), 1.0);
}`;

/* ------------------------------------------------------------- composite -- */
/* Sky is evaluated inline rather than in its own pass, which removes a
   full-resolution HDR write and read from every frame. */
export const composite = `
uniform sampler2D uClouds;
uniform sampler2D uGod;
uniform vec3  uGodColor;
uniform float uGodStrength;
uniform float uCosSunSpread;
uniform float uCloudsPresent;
varying vec2 vUv;

void main() {
  vec2 ndc = vUv * 2.0 - 1.0;
  vec3 dir = normalize(uCamFwd
    + uCamRight * ndc.x * uTanHalfFov * uAspect
    + uCamUp * ndc.y * uTanHalfFov);

  vec3 sky = skyRadiance(dir);
  /* When the deck cannot be in frame at all the march is not dispatched, so
     the cloud buffer holds a stale frame — do not sample it. Skipping the
     fetch is also why this is worth a uniform rather than a cleared buffer. */
  vec4 cl = uCloudsPresent > 0.5 ? texture2D(uClouds, vUv) : vec4(0.0, 0.0, 0.0, 1.0);
  vec3 col = sky * cl.a + cl.rgb;

  if (uGodStrength > 0.0) {
    col += uGodColor * texture2D(uGod, vUv).r * uGodStrength * uCosSunSpread;
  }

  gl_FragColor = vec4(col, 1.0);
}`;

/* ----------------------------------------------------------------- bloom -- */
export const bright = `
uniform sampler2D uTex;
uniform float uThreshold;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(uTex, vUv).rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  float k = max(0.0, l - uThreshold) / max(l, 1e-4);
  gl_FragColor = vec4(c * k, 1.0);
}`;

export const downsample = `
uniform sampler2D uTex;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(uTex, vUv).rgb * 0.25;
  c += texture2D(uTex, vUv + vec2( uTexel.x,  uTexel.y)).rgb * 0.1875;
  c += texture2D(uTex, vUv + vec2(-uTexel.x,  uTexel.y)).rgb * 0.1875;
  c += texture2D(uTex, vUv + vec2( uTexel.x, -uTexel.y)).rgb * 0.1875;
  c += texture2D(uTex, vUv + vec2(-uTexel.x, -uTexel.y)).rgb * 0.1875;
  gl_FragColor = vec4(c, 1.0);
}`;

export const upsample = `
uniform sampler2D uTex;
uniform sampler2D uPrev;
uniform vec2 uTexel;
uniform float uRadius;
varying vec2 vUv;
void main() {
  vec2 o = uTexel * uRadius * 2.0;
  vec3 c = texture2D(uTex, vUv + vec2(-o.x,  o.y)).rgb;
  c += texture2D(uTex, vUv + vec2( 0.0,  o.y)).rgb * 2.0;
  c += texture2D(uTex, vUv + vec2( o.x,  o.y)).rgb;
  c += texture2D(uTex, vUv + vec2(-o.x,  0.0)).rgb * 2.0;
  c += texture2D(uTex, vUv).rgb * 4.0;
  c += texture2D(uTex, vUv + vec2( o.x,  0.0)).rgb * 2.0;
  c += texture2D(uTex, vUv + vec2(-o.x, -o.y)).rgb;
  c += texture2D(uTex, vUv + vec2( 0.0, -o.y)).rgb * 2.0;
  c += texture2D(uTex, vUv + vec2( o.x, -o.y)).rgb;
  c /= 16.0;
  gl_FragColor = vec4(c + texture2D(uPrev, vUv).rgb, 1.0);
}`;

/* --------------------------------------------------------- auto exposure -- */
export const lumaInit = `
uniform sampler2D uTex;
varying vec2 vUv;
void main() {
  vec3 c = texture2D(uTex, vUv).rgb;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  gl_FragColor = vec4(log2(max(l, 1e-4)), 0.0, 0.0, 1.0);
}`;

export const lumaReduce = `
uniform sampler2D uTex;
varying vec2 vUv;
void main() {
  float sum = 0.0;
  for (int y = 0; y < 8; y++) {
    for (int x = 0; x < 8; x++) {
      vec2 uv = (vec2(float(x), float(y)) + 0.5) / 8.0;
      sum += texture2D(uTex, uv).r;
    }
  }
  gl_FragColor = vec4(sum / 64.0, 0.0, 0.0, 1.0);
}`;

export const adapt = `
uniform sampler2D uCurrent;
uniform sampler2D uPrevious;
uniform float uSpeed;
uniform float uDelta;
varying vec2 vUv;
void main() {
  float cur = texture2D(uCurrent, vec2(0.5)).r;
  float prev = texture2D(uPrevious, vec2(0.5)).r;
  float k = 1.0 - exp(-uDelta * uSpeed);
  gl_FragColor = vec4(mix(prev, cur, clamp(k, 0.0, 1.0)), 0.0, 0.0, 1.0);
}`;

/* ----------------------------------------------------------------- final -- */
export const final = `
uniform sampler2D uHdr;
uniform sampler2D uBloom;
uniform sampler2D uAdapt;
uniform float uBloomStrength;
uniform float uBloomEnabled;
uniform float uKey;
uniform float uCompensation;
uniform float uMinExposure;
uniform float uMaxExposure;
uniform float uAutoExposure;
uniform float uTonemap;
uniform float uHuePreserve;
varying vec2 vUv;

vec3 acesFilm(vec3 x) {
  const mat3 IN = mat3(
    0.59719, 0.07600, 0.02840,
    0.35458, 0.90834, 0.13383,
    0.04823, 0.01566, 0.83777);
  const mat3 OUT = mat3(
     1.60475, -0.10208, -0.00327,
    -0.53108,  1.10813, -0.07276,
    -0.07367, -0.00605,  1.07602);
  vec3 v = IN * x;
  vec3 a = v * (v + 0.0245786) - 0.000090537;
  vec3 b = v * (0.983729 * v + 0.4329510) + 0.238081;
  return clamp(OUT * (a / b), 0.0, 1.0);
}

vec3 reinhard(vec3 x) { return x / (1.0 + x); }

/* **Hue-preserving tone mapping.**

   Applied per channel, any filmic curve has a path to white: the brightest
   channel saturates first and the others catch up, so a burnt-orange cloud at
   radiance (3.0, 1.5, 0.75) lands near (1.0, 0.85, 0.6) — pale, and no preset
   value can pull the colour back because the hue was crushed by the curve, not
   by the lighting.

   The alternative is to tone map the *luminance* and keep the chroma ratio, so
   a bright cloud gets brighter without walking toward white. Taken alone that
   over-saturates and pushes channels out of gamut, so uHuePreserve mixes
   between the two: 0 is stock filmic, 1 is fully hue-preserving, and the
   interesting range for a sunset is about 0.5-0.8. */
vec3 tonemapHuePreserving(vec3 c, float amount) {
  vec3 perChannel = uTonemap > 0.5 ? acesFilm(c) : reinhard(c);
  if (amount < 0.001) return perChannel;
  float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
  vec3 mapped = uTonemap > 0.5 ? acesFilm(vec3(l)) : reinhard(vec3(l));
  vec3 byLuma = c * (mapped.x / max(l, 1e-5));
  return clamp(mix(perChannel, byLuma, amount), 0.0, 1.0);
}

void main() {
  vec3 hdr = texture2D(uHdr, vUv).rgb;
  if (uBloomEnabled > 0.5) {
    hdr += texture2D(uBloom, vUv).rgb * uBloomStrength;
  }

  float exposure = uCompensation;
  if (uAutoExposure > 0.5) {
    float avg = exp2(texture2D(uAdapt, vec2(0.5)).r);
    exposure = clamp(uKey / max(avg, 1e-4), uMinExposure, uMaxExposure) * uCompensation;
  }

  vec3 c = hdr * exposure;
  c = tonemapHuePreserving(c, uHuePreserve);
  c = pow(max(c, vec3(0.0)), vec3(1.0 / 2.2));

  // gentle ordered dither to kill 8-bit banding in the sky gradient
  float d = (ign(gl_FragCoord.xy) - 0.5) / 255.0;
  gl_FragColor = vec4(c + d, 1.0);
}`;

export const blit = `
uniform sampler2D uTex;
uniform sampler2D uAdapt;
uniform float uKey;
uniform float uCompensation;
uniform float uMinExposure;
uniform float uMaxExposure;
uniform float uAutoExposure;
varying vec2 vUv;

/* **Exposed, but not tone mapped.**

   The linear output path is for a host that owns the frame's tone curve, and it
   hands over radiance rather than pixels so that one ACES and one encode cover
   the sky, the terrain and the water alike.

   The *exposure* is a different question from the curve, and it does not travel
   with it. This gain is measured over uAdapt, which is a reduction of the sky
   buffer alone — so it is the stop that makes THE SKY sit at uKey, and it is
   only that. Handing it to the host to apply to everything measures one thing
   and corrects another: on a moonlit night the sky's gain rails at 4x and the
   moonlit ground, which was never in the measurement, blows out to white.

   So the sky wears its own gain, here, in linear, and the host multiplies its
   authored stop over the top. Identical arithmetic to final — deliberately,
   because these two paths differing in exposure is a difference nobody would
   look for. */
void main() {
  vec3 hdr = texture2D(uTex, vUv).rgb;
  float exposure = uCompensation;
  if (uAutoExposure > 0.5) {
    float avg = exp2(texture2D(uAdapt, vec2(0.5)).r);
    exposure = clamp(uKey / max(avg, 1e-4), uMinExposure, uMaxExposure) * uCompensation;
  }
  gl_FragColor = vec4(hdr * exposure, 1.0);
}`;
