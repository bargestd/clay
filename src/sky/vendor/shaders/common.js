/* Shared GLSL — fullscreen vertex, atmosphere math + constants, and the
   virtual-3D-texture atlas sampler every other shader builds on. */

/* Fullscreen triangle/quad vertex shader used by every pass. */
export const vert = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}`;

/* ---------------------------------------------------------------- common -- */
export const common = `
#define PI 3.141592653589793
#define R_GROUND 6360000.0
#define R_TOP    6420000.0

const vec3  BETA_RAYLEIGH = vec3(5.802e-6, 13.558e-6, 33.1e-6);
const float BETA_MIE_S    = 3.996e-6;
const float BETA_MIE_A    = 4.400e-6;
const vec3  BETA_OZONE    = vec3(0.650e-6, 1.881e-6, 0.085e-6);

float saturate1(float x) { return clamp(x, 0.0, 1.0); }
vec3  saturate3(vec3 x)  { return clamp(x, vec3(0.0), vec3(1.0)); }

float remap(float v, float lo, float hi, float nlo, float nhi) {
  return nlo + (v - lo) * (nhi - nlo) / max(hi - lo, 1e-6);
}

/* Ray/sphere at planet scale. A naive dot(ro,ro) - r*r loses every significant
   bit in fp32 (both terms are ~4e13), so radii are always differenced as
   heights and the quadratic uses the stable root pairing. Misses return
   (-1.0, -2.0) so every caller's "> 0.0" test rejects them. */
vec2 stableRoots(float b, float c, float d) {
  float sq = sqrt(d);
  float t0 = -b - sq;
  float t1 = -b + sq;
  if (b > 0.0) { if (abs(t0) > 1e-6) t1 = c / t0; }
  else         { if (abs(t1) > 1e-6) t0 = c / t1; }
  return vec2(t0, t1);
}

// Origin on the +Y axis at height hCam; shell at height hShell above ground.
vec2 raySphereH(float hCam, vec3 rd, float hShell) {
  float b = (R_GROUND + hCam) * rd.y;
  float c = (hCam - hShell) * (2.0 * R_GROUND + hCam + hShell);
  float d = b * b - c;
  if (d < 0.0) return vec2(-1.0, -2.0);
  return stableRoots(b, c, d);
}

// General origin, used for the ground-shadow test at arbitrary sample points.
vec2 raySphereR(vec3 ro, vec3 rd, float radius) {
  float r0 = length(ro);
  float b = dot(ro, rd);
  float c = (r0 - radius) * (r0 + radius);
  float d = b * b - c;
  if (d < 0.0) return vec2(-1.0, -2.0);
  return stableRoots(b, c, d);
}

void atmosDensity(float h, float turbidity, out float dR, out float dM, out float dO) {
  dR = exp(-max(h, 0.0) / 8000.0);
  dM = exp(-max(h, 0.0) / 1200.0) * turbidity;
  dO = max(0.0, 1.0 - abs(h - 25000.0) / 15000.0);
}

vec3 atmosExtinction(float h, float rayleigh, float turbidity) {
  float dR, dM, dO;
  atmosDensity(h, turbidity, dR, dM, dO);
  return BETA_RAYLEIGH * rayleigh * dR
       + vec3(BETA_MIE_S + BETA_MIE_A) * dM
       + BETA_OZONE * dO;
}

float phaseRayleigh(float c) { return (3.0 / (16.0 * PI)) * (1.0 + c * c); }

float phaseHG(float c, float g) {
  float g2 = g * g;
  float d = 1.0 + g2 - 2.0 * g * c;
  return (1.0 - g2) / (4.0 * PI * max(d * sqrt(max(d, 1e-4)), 1e-4));
}

// Transmittance LUT lookup: x = cos(sun zenith), y = altitude.
vec3 sampleTransmittance(sampler2D lut, float h, float mu) {
  vec2 uv = vec2(mu * 0.5 + 0.5, saturate1(h / (R_TOP - R_GROUND)));
  return textureLod(lut, uv, 0.0).rgb;
}

// Sky-view LUT mapping. u = angle from the sun's azimuth, v = warped zenith.
vec2 skyViewUV(vec3 dir, vec3 sunHoriz) {
  vec3 dh = dir - vec3(0.0, dir.y, 0.0);
  float lh = length(dh);
  float u = 0.5;
  if (lh > 1e-4) u = acos(clamp(dot(dh / lh, sunHoriz), -1.0, 1.0)) / PI;
  float s = sqrt(abs(dir.y));
  float v = 0.5 + 0.5 * sign(dir.y) * s;
  return vec2(u, v);
}

vec3 skyViewDir(vec2 uv, vec3 sunHoriz) {
  float az = uv.x * PI;
  float x  = 2.0 * uv.y - 1.0;
  float cy = sign(x) * x * x;
  float sy = sqrt(max(0.0, 1.0 - cy * cy));
  vec3 right = vec3(-sunHoriz.z, 0.0, sunHoriz.x);
  return normalize(sy * (cos(az) * sunHoriz + sin(az) * right) + vec3(0.0, cy, 0.0));
}

// Interleaved gradient noise — used for march dithering.
float ign(vec2 p) {
  return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715))));
}

vec3 hash33(vec3 p) {
  p = fract(p * vec3(0.1031, 0.1030, 0.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.xxy + p.yxx) * p.zyx);
}

float hash13(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
`;

/* One sample of a noise volume.

   A real 3D texture, repeating on all three axes, so this is one hardware
   trilinear fetch. It used to be a 2D atlas of slices standing in for one
   (WebGL1 had no 3D textures, and three has not run on WebGL1 since r163):
   two bilinear fetches, a blend between them and a dozen operations of slice
   arithmetic, at every one of the seven density samples a lit march step
   takes — and the atlas could only clamp at a tile's edge in x and y, where
   the volume is meant to wrap.

   textureLod, at level 0, here and wherever else a fetch sits inside the
   march's loops or behind its early returns (the weather map, the LUTs, the
   god rays' sweep). None of those textures has mipmaps, so the level is 0
   either way and the pixels are the same; but a plain fetch asks for
   screen-space derivatives, which are undefined inside control flow that
   differs from pixel to pixel and which the GPU has to shade whole 2x2 quads
   to supply. */
export const volume = `
vec4 tex3D(sampler3D tex, vec3 p) {
  return textureLod(tex, p, 0.0);
}`;
