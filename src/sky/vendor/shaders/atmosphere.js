/* Atmosphere passes — transmittance LUT, sky-view LUT, and skyRadiance()
   (sun/moon discs, stars, cirrus, haze) evaluated inline by the composite. */

/* --------------------------------------------------------- transmittance -- */
export const transmittance = `
uniform float uRayleigh;
uniform float uTurbidity;
varying vec2 vUv;

void main() {
  float mu = vUv.x * 2.0 - 1.0;
  float h  = vUv.y * (R_TOP - R_GROUND);

  vec3 ro = vec3(0.0, R_GROUND + h, 0.0);
  vec3 rd = vec3(sqrt(max(0.0, 1.0 - mu * mu)), mu, 0.0);

  vec2 tTop = raySphereH(h, rd, R_TOP - R_GROUND);
  vec2 tGnd = raySphereH(h, rd, 0.0);
  float tMax = tTop.y;
  if (tGnd.x > 0.0 && tGnd.x < tMax) tMax = tGnd.x;

  vec3 od = vec3(0.0);
  const int STEPS = 40;
  float dt = tMax / float(STEPS);
  for (int i = 0; i < STEPS; i++) {
    vec3 p = ro + rd * (float(i) + 0.5) * dt;
    od += atmosExtinction(length(p) - R_GROUND, uRayleigh, uTurbidity) * dt;
  }
  gl_FragColor = vec4(exp(-od), 1.0);
}`;

/* -------------------------------------------------------------- sky view -- */
export const skyView = `
uniform sampler2D uTransmittance;
uniform vec3  uSunDir;
uniform vec3  uSunHoriz;
uniform vec3  uSunColor;
uniform float uSunIntensity;
uniform vec3  uMoonDir;
uniform vec3  uMoonColor;
uniform float uMoonIntensity;
uniform float uCamAlt;
uniform float uRayleigh;
uniform float uTurbidity;
uniform float uMieG;
uniform float uMieStrength;
uniform float uMultiScatter;
uniform vec3  uGroundAlbedo;
varying vec2 vUv;

vec3 lightAt(vec3 p, vec3 L, vec3 col, float h, float cosT, float dR, float dM) {
  float muL = dot(normalize(p), L);
  vec3 T = sampleTransmittance(uTransmittance, h, muL);
  float shadow = raySphereR(p, L, R_GROUND).x > 0.0 ? 0.0 : 1.0;

  vec3 sR = BETA_RAYLEIGH * uRayleigh * dR;
  float sM = BETA_MIE_S * dM * (1.0 + uMieStrength * 3.0);

  vec3 single = (sR * phaseRayleigh(cosT) + vec3(sM) * phaseHG(cosT, uMieG)) * T * shadow;
  vec3 multi  = (sR + vec3(sM)) * uMultiScatter * (0.25 / PI) * (T * 0.75 + 0.25) * 0.55;
  return (single + multi) * col;
}

void main() {
  vec3 dir = skyViewDir(vUv, uSunHoriz);
  float hCam = max(uCamAlt, 1.0);
  vec3 ro  = vec3(0.0, R_GROUND + hCam, 0.0);

  vec2 tTop = raySphereH(hCam, dir, R_TOP - R_GROUND);
  vec2 tGnd = raySphereH(hCam, dir, 0.0);
  float tMax = tTop.y;
  bool hitGround = (tGnd.x > 0.0);
  if (hitGround) tMax = tGnd.x;
  tMax = min(tMax, 3.0e6);

  float cosSun  = dot(dir, uSunDir);
  float cosMoon = dot(dir, uMoonDir);

  vec3 L = vec3(0.0);
  vec3 T = vec3(1.0);

  const int STEPS = 32;
  float tPrev = 0.0;
  for (int i = 0; i < STEPS; i++) {
    float f = float(i + 1) / float(STEPS);
    float t = tMax * f * f;
    float dt = t - tPrev;
    vec3 p = ro + dir * (tPrev + dt * 0.5);
    tPrev = t;

    float h = length(p) - R_GROUND;
    float dR, dM, dO;
    atmosDensity(h, uTurbidity, dR, dM, dO);

    vec3 sigmaE = BETA_RAYLEIGH * uRayleigh * dR
                + vec3(BETA_MIE_S + BETA_MIE_A) * dM
                + BETA_OZONE * dO;

    vec3 S = lightAt(p, uSunDir, uSunColor * uSunIntensity, h, cosSun, dR, dM)
           + lightAt(p, uMoonDir, uMoonColor * uMoonIntensity * 0.02, h, cosMoon, dR, dM);

    vec3 stepT = exp(-sigmaE * dt);
    vec3 Sint = (S - S * stepT) / max(sigmaE, vec3(1e-9));
    L += T * Sint;
    T *= stepT;
    if (max(T.r, max(T.g, T.b)) < 0.002) break;
  }

  if (hitGround) {
    vec3 gp = ro + dir * tGnd.x;
    vec3 n = normalize(gp);
    float ndl = max(dot(n, uSunDir), 0.0);
    vec3 gT = sampleTransmittance(uTransmittance, 0.0, dot(n, uSunDir));
    vec3 ground = uGroundAlbedo / PI * (
        ndl * gT * uSunColor * uSunIntensity
      + max(dot(n, uMoonDir), 0.0) * uMoonColor * uMoonIntensity * 0.02
      + vec3(0.02) * uMultiScatter);
    L += T * ground;
  }

  gl_FragColor = vec4(max(L, vec3(0.0)), 1.0);
}`;

/* ------------------------------------------------------------------- sky -- */
/* Not a pass of its own any more: skyRadiance() is called from the composite
   shader so the sky never round-trips through a full-res render target. */
export const skyCore = `
uniform sampler2D uSkyView;
uniform sampler2D uTransmittance;
uniform sampler2D uWeather;
uniform vec3  uCamPos;
uniform vec3  uCamRight;
uniform vec3  uCamUp;
uniform vec3  uCamFwd;
uniform float uTanHalfFov;
uniform float uAspect;
uniform vec3  uSunDir;
uniform vec3  uSunHoriz;
uniform vec3  uSunColor;
uniform float uSunIntensity;
uniform float uSunDiscSize;
uniform vec3  uMoonDir;
uniform vec3  uMoonColor;
uniform float uMoonIntensity;
uniform float uMoonSize;
uniform float uMoonPhase;
uniform float uMoonDiscBright;
uniform float uSkyMultiScatter;
uniform float uStarIntensity;
uniform float uStarRotation;
uniform float uCirrusScale;
uniform float uCirrusStrength;
uniform float uHazeDensity;
uniform float uHazeScale;
uniform vec2  uWindOffset;
uniform float uTime;

/* --- night sky ---------------------------------------------------------- */
mat3 rotY(float a) {
  float c = cos(a), s = sin(a);
  return mat3(c, 0.0, -s, 0.0, 1.0, 0.0, s, 0.0, c);
}

vec3 starField(vec3 d) {
  vec3 acc = vec3(0.0);
  for (int layer = 0; layer < 2; layer++) {
    float scale = layer == 0 ? 260.0 : 520.0;
    vec3 p = d * scale;
    vec3 i = floor(p);
    vec3 f = fract(p);
    vec3 r = hash33(i);
    float rarity = layer == 0 ? 0.955 : 0.988;
    if (r.z > rarity) {
      float dist = length(f - r);
      float core = pow(max(0.0, 1.0 - dist / 0.42), 14.0);
      float tw = 0.65 + 0.35 * sin(uTime * (1.4 + r.x * 3.0) + r.y * 28.0);
      vec3 tint = mix(vec3(0.72, 0.82, 1.0), vec3(1.0, 0.86, 0.68), r.x);
      acc += tint * core * tw * (layer == 0 ? 1.0 : 0.55);
    }
  }
  return acc;
}

float milkyWay(vec3 d) {
  vec3 axis = normalize(vec3(0.36, 0.52, -0.77));
  float band = 1.0 - abs(dot(d, axis));
  float m = smoothstep(0.72, 1.0, band);
  float n = hash13(floor(d * 46.0)) * 0.5 + hash13(floor(d * 118.0)) * 0.5;
  return m * m * (0.35 + 0.65 * n);
}

vec3 skyRadiance(vec3 dir) {
  vec3 sky = texture2D(uSkyView, skyViewUV(dir, uSunHoriz)).rgb * uSkyMultiScatter;

  float camAlt = max(uCamPos.y, 1.0);
  vec3 viewT = sampleTransmittance(uTransmittance, camAlt, dir.y);

  /* --- night sky, faded out by daylight --------------------------------- */
  float nightFade = smoothstep(0.10, -0.06, uSunDir.y);
  if (uStarIntensity > 0.0 && nightFade > 0.001) {
    vec3 sd = rotY(uStarRotation) * dir;
    float above = smoothstep(-0.06, 0.08, dir.y);
    vec3 stars = starField(sd) * 3.2;
    vec3 galaxy = milkyWay(sd) * vec3(0.34, 0.38, 0.55) * 0.5;
    sky += (stars + galaxy) * uStarIntensity * nightFade * above * viewT;
  }

  /* --- sun disc with limb darkening ------------------------------------- */
  float cs = 1.0 - dot(dir, uSunDir);
  float disc = 1.0 - smoothstep(uSunDiscSize * 0.55, uSunDiscSize, cs);
  if (disc > 0.0) {
    float r = saturate1(cs / max(uSunDiscSize, 1e-6));
    float limb = pow(max(0.0, 1.0 - r * r), 0.28);
    sky += uSunColor * uSunIntensity * 26.0 * disc * limb * viewT;
  }
  /* soft aureole around the sun */
  sky += uSunColor * uSunIntensity * 0.06 * viewT
       * pow(max(0.0, dot(dir, uSunDir)), 900.0);

  /* --- moon, phase-shaded ----------------------------------------------- */
  float cm = 1.0 - dot(dir, uMoonDir);
  if (cm < uMoonSize * 2.5 && uMoonIntensity > 0.0) {
    float ang = sqrt(max(uMoonSize * 2.0, 1e-8));
    vec3 mx = normalize(cross(vec3(0.0, 1.0, 0.0), uMoonDir));
    vec3 my = cross(uMoonDir, mx);
    vec2 q = vec2(dot(dir, mx), dot(dir, my)) / ang;
    float qq = dot(q, q);
    if (qq < 1.0) {
      float z = sqrt(max(0.0, 1.0 - qq));
      vec3 n = normalize(q.x * mx + q.y * my + z * uMoonDir);
      float ph = uMoonPhase * 2.0 * PI;
      vec3 lit = normalize(cos(ph) * uMoonDir + sin(ph) * mx);
      float lam = max(0.0, dot(n, lit));
      float maria = 0.78 + 0.22 * hash13(floor(n * 26.0));
      float edge = 1.0 - smoothstep(0.86, 1.0, qq);
      sky += uMoonColor * uMoonIntensity * uMoonDiscBright
           * lam * maria * edge * nightFade * viewT;
    }
    /* halo */
    sky += uMoonColor * uMoonIntensity * 0.035 * nightFade * viewT
         * pow(max(0.0, dot(dir, uMoonDir)), 1400.0);
  }

  /* --- cirrus veil, high above the cumulus layer ------------------------ */
  if (uCirrusStrength > 0.0 && dir.y > 0.012) {
    float t = (9500.0 - camAlt) / dir.y;
    if (t > 0.0) {
      vec2 cu = (uCamPos.xz + dir.xz * t + uWindOffset * 0.35) / max(uCirrusScale, 1.0);
      vec4 w = texture2D(uWeather, cu);
      float streak = w.r * 0.65 + w.b * 0.35;
      streak = smoothstep(0.42, 0.86, streak);
      float fade = smoothstep(0.012, 0.10, dir.y) * (1.0 - smoothstep(0.55, 1.0, dir.y));
      float lit = 0.35 + 0.65 * pow(max(0.0, dot(dir, uSunDir)) * 0.5 + 0.5, 3.0);
      vec3 cirrusCol = (uSunColor * uSunIntensity * 0.09 * max(uSunDir.y + 0.12, 0.0)
                       + uMoonColor * uMoonIntensity * 0.004) * lit;
      sky = mix(sky, sky * 0.82 + cirrusCol, streak * fade * saturate1(uCirrusStrength));
    }
  }

  /* --- ground haze ------------------------------------------------------ */
  if (uHazeDensity > 0.0) {
    float hazeAmt = uHazeDensity * 0.06 * exp(-max(camAlt, 0.0) / max(uHazeScale, 1.0));
    float horiz = exp(-max(dir.y, 0.0) * 7.0);
    vec3 hazeCol = texture2D(uSkyView, skyViewUV(
      normalize(vec3(dir.x, 0.03, dir.z)), uSunHoriz)).rgb * uSkyMultiScatter;
    sky = mix(sky, hazeCol, saturate1(hazeAmt * horiz));
  }

  return max(sky, vec3(0.0));
}`;
