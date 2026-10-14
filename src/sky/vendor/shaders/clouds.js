/* Volumetric clouds — the raymarch itself and the temporal resolve that
   folds the jittered quarter-res march into a full-res history buffer. */

/* ------------------------------------------------------------ cloud field -- */
/*
 * The uniforms and the density function, WITHOUT a `main`.
 *
 * Split out because two passes need to agree on what a cloud is: the march
 * that draws them, and the shadow map that works out what they hide the sun
 * from. A second copy of `cloudDensityW` would be a second cloud field, and
 * the two would drift the first time anyone tuned erosion — the ground would
 * be shadowed by clouds that are not the ones on screen. Same rule the sun
 * direction already lives under.
 */
// language=GLSL
export const cloudField = `
uniform sampler3D uBaseNoise;
uniform sampler3D uDetailNoise;
uniform sampler2D uWeather;
uniform sampler2D uSkyView;
uniform sampler2D uTransmittance;

uniform vec3  uCamPos;
uniform vec3  uCamRight;
uniform vec3  uCamUp;
uniform vec3  uCamFwd;
uniform float uTanHalfFov;
uniform float uAspect;
uniform vec2  uMarchRes;
uniform vec2  uJitter;
uniform float uBlock;

uniform vec3  uSunDir;
uniform vec3  uSunHoriz;
uniform vec3  uSunColor;
uniform float uSunIntensity;
uniform vec3  uMoonDir;
uniform vec3  uMoonColor;
uniform float uMoonIntensity;
uniform float uMoonGain;
uniform float uSkyMultiScatter;
uniform float uSunTintStrength;
uniform float uPainterly;
uniform float uPainterlySteps;
uniform float uPainterlyEdge;
uniform float uPainterlySaturation;

uniform float uAltitude;
uniform float uThickness;
uniform float uDensity;
uniform float uCoverage;
uniform float uHorizonCovStart;
uniform float uHorizonCovRamp;
uniform float uHorizonCovAmount;
uniform float uEdgeSoftness;
uniform float uEdgeSoftnessFalloff;
uniform float uWeatherScale;
uniform float uSpacing;
uniform float uBaseScale;
uniform float uErosionScaleMul;
uniform float uBaseStrength;
uniform float uErosionBase;
uniform float uErosionPeak;
uniform float uErosionShape;
uniform float uErosionMaxDist;
uniform float uBaseWeatherStrength;
uniform float uBaseWeatherHStart;
uniform float uBaseWeatherHEnd;

uniform float uScatterAlbedo;
uniform float uPowderStrength;
uniform float uAmbientIntensity;
uniform vec3  uGroundBounce;
uniform float uBaseShadowStrength;
uniform float uBaseShadowHeight;
uniform float uPhaseG;

uniform vec2  uWindOffset;
uniform vec2  uWindDir;
uniform float uWindSkew;
uniform float uEvolution;

uniform float uHorizonMeltStart;
uniform float uHorizonMeltEnd;
uniform float uFogDensity;
uniform float uFogFarStart;
uniform float uFogFarEnd;
uniform float uHazeDensityScale;

uniform float uLightStepSize;
uniform float uConeSpread;
uniform float uBaseStepSize;
uniform float uStepConeFactor;
uniform float uMaxOpticalDepth;
uniform float uDither;
uniform float uFrame;

varying vec2 vUv;

float heightGradientFor(float h, float type) {
  float base = mix(0.03, 0.10, type);
  float top  = mix(0.28, 0.98, type);
  return smoothstep(0.0, base, h) * (1.0 - smoothstep(top * 0.55, top, h));
}

/* The weather map varies over tens of kilometres, so one fetch is reused for a
   whole light march instead of being re-fetched at every tap. */
vec4 sampleWeather(vec3 wp) {
  vec2 wuv = (wp.xz + uWindOffset * 0.4) / max(uWeatherScale, 1.0);
  return textureLod(uWeather, wuv, 0.0);
}

/* Distance-driven coverage. Depends only on the ray distance, so it is one
   value for a march step AND for all seven light taps hanging off it — it used
   to be recomputed inside each of them. Same reasoning as sampleWeather above,
   which the file already threads through for the same reason. */
float coverageAt(float dist) {
  return clamp(uCoverage + uHorizonCovAmount *
    smoothstep(uHorizonCovStart, uHorizonCovStart + max(uHorizonCovRamp, 1.0), dist),
    0.0, 1.0);
}

/* Ordered so the cheap rejections happen before any volume fetch: height
   bounds first, then the height gradient, then coverage, then the noise. */
float cloudDensityW(vec3 wp, float hf, float cov, vec4 w, float detailOn) {
  if (hf < 0.004 || hf > 0.996) return 0.0;

  float grad = heightGradientFor(hf, w.b);
  if (grad < 0.002) return 0.0;

  float wInfl = mix(uBaseWeatherStrength, 1.0,
    smoothstep(uBaseWeatherHStart, max(uBaseWeatherHEnd, uBaseWeatherHStart + 0.02), hf));
  /*
   * Spacing: a contrast shaper on the FIELD, not a threshold on the result.
   *
   * Coverage cannot express this. Cluster placement is smooth gradient fbm, so
   * coverage is a level set of one landscape: slice lower and every island
   * grows until they merge, slice higher and they all shrink together. Island
   * size and gap width move along ONE degree of freedom, and "the same clouds,
   * further apart" is not on that curve at any threshold.
   *
   * pow on [0,1] has a fixed point at 1.0, so cluster cores keep exactly the
   * coverage they had and only the mid-ground collapses: 0.5 becomes 0.0625 at
   * full spacing. That is the property no threshold can have.
   *
   * Applied to w.r BEFORE the height mix, never to mass after it. mass
   * has already been blended toward the constant 0.55 at low heights, so
   * shaping afterwards drives that constant down and uniformly thins the
   * deck's underside — a thinner slab, not wider gaps.
   */
  float spaced = pow(saturate1(w.r), 1.0 + uSpacing * 3.0);
  float mass = mix(0.55, spaced, wInfl);
  float covLocal = saturate1(cov * (0.35 + 1.30 * mass));
  if (covLocal < 0.012) return 0.0;

  /*
   * The density ramp's two edges, worked out BEFORE the volume fetch rather
   * than after it, because the lower one is also a bound on the fetch itself.
   *
   * shape is saturated, so base = shape * grad can never exceed grad; and the
   * ramp below returns exactly 0.0 for any base at or under its lower edge.
   * So wherever grad <= rampLo the density is zero whatever the noise says,
   * and both 3D fetches (base here, erosion below) are skipped. That is most
   * of the deck: the rise and fall of the height profile, and everywhere the
   * weather map's coverage leaves the edge above the profile's peak. The
   * march spends most of its steps looking for cloud in exactly that air.
   *
   * It cannot move a pixel: the early return is the value the ramp would
   * have produced.
   *
   * Painterly narrows the density ramp: a hand-painted cloud has a drawn
   * edge, not a photographic one that dissolves over hundreds of metres.
   * Narrowed about its MIDPOINT, not its lower bound — dropping the upper
   * bound alone
   * moves the half-density surface down with it, which does not sharpen the
   * cloud, it inflates it: the first attempt turned a field of cumulus into
   * one solid white mass. Centred, the silhouette stays put and only the
   * falloff across it tightens.
   */
  float lo = 1.0 - covLocal;
  float soft = max(0.02, uEdgeSoftness * max(uEdgeSoftnessFalloff, 0.1));
  float mid = lo + soft * 0.5;
  float halfBand = mix(soft, max(soft * 0.3, 0.02), uPainterly) * 0.5;
  float rampLo = max(mid - halfBand, 0.0);
  if (grad <= rampLo) return 0.0;

  vec3 wind = vec3(uWindOffset.x, 0.0, uWindOffset.y);
  vec3 skew = vec3(uWindDir.x, 0.0, uWindDir.y) * (hf * uWindSkew);
  vec3 sp = (wp + wind + skew) / max(uBaseScale, 1.0);
  sp.y += uEvolution * 0.02;
  vec4 b = tex3D(uBaseNoise, sp);
  float wfbm = b.g * 0.625 + b.b * 0.25 + b.a * 0.125;
  float shape = saturate1(remap(b.r, (wfbm - 1.0) * uBaseStrength, 1.0, 0.0, 1.0));

  float base = shape * grad;
  float d = smoothstep(rampLo, min(mid + halfBand, 1.0), base);

  if (detailOn > 0.5 && d > 0.001 && d < 0.995) {
    vec3 dp = (wp + wind * 1.35) / max(uBaseScale * max(uErosionScaleMul, 0.01), 1.0);
    dp.y += uEvolution * 0.06;
    vec3 det = tex3D(uDetailNoise, dp).rgb;
    float dfbm = det.r * 0.625 + det.g * 0.25 + det.b * 0.125;
    float wisp = mix(1.0 - dfbm, dfbm, saturate1(hf * 3.0));
    float es = mix(uErosionBase, uErosionPeak, pow(saturate1(hf), max(uErosionShape, 0.01)));
    /* and it holds a rounded silhouette rather than wispy fringe, so the
       high-frequency erosion is eased back — only partway, since erosion also
       carves clouds apart and removing it entirely merges them into a slab */
    es *= mix(1.0, 0.6, uPainterly);
    d = saturate1(remap(d, wisp * es * 0.35, 1.0, 0.0, 1.0));
  }

  return d * uDensity;
}
`;

/* --------------------------------------------------------- cloud shadows -- */
/*
 * How much sun reaches the ground, as a world-space map.
 *
 * ## Why a marched map and not a formula over the weather texture
 *
 * The first version handed the host `uCoverage`, `uSpacing` and the weather
 * texture and let it re-derive a shadow. It dimmed the ground by the right
 * average and produced no shadows at all: the weather map varies over TENS of
 * kilometres, and everything that makes a cloud a discrete object — the 3D
 * base noise at `uBaseScale`, the height gradient, the erosion — lives in
 * `cloudDensityW` and is invisible from outside. A lagoon three kilometres
 * across sat under one nearly-constant weather texel, so the whole scene got
 * the same slightly-darker grade. Correct on average, useless to look at.
 *
 * So this marches the real field, along the real sun ray, and writes the
 * transmittance. Coverage, spacing, density, thickness and erosion all reach
 * the ground because they are all inside the function being marched.
 *
 * ## Cheap enough to do every frame
 *
 * 256x256 texels times SHADOW_STEPS taps is under half a million density
 * evaluations with NO light march hanging off each one — the expensive part of
 * the main march is `lightMarch`'s seven taps per step, and a shadow needs
 * none of it. Measured against the camera march it is noise.
 *
 * ## Along the sun, not straight down
 *
 * A 4 km deck with the sun at 40 degrees throws its shadow ~4.8 km sideways.
 * Sampling the cloud directly overhead puts the shadow under the cloud, which
 * only looks right at noon and looks wrong all day.
 */
// language=GLSL
export const cloudShadow = `
/* Only what cloudField does not already declare — it carries the noise
   atlases, the sun and every shaping term, and re-declaring one is a GLSL
   redefinition error, not a shadowing warning. */
/* Region: xy = world XZ of the map's min corner, z = side length in metres. */
uniform vec3  uRegion;
/* Ground altitude the map is computed for. One plane, not a heightfield: the
   shadow of a 4 km cloud does not move measurably over a few hundred metres
   of terrain relief. */
uniform float uGroundY;
/* Multiple scattering the march does not follow — see SHADOW_DENSITY. */
uniform float uShadowDensity;

void main() {
  vec3 L = normalize(uSunDir);
  /*
   * Below the horizon there is no sun to occlude, and the march would run
   * downward through the ground. Full transmittance, and let whatever lights
   * the night do its own thing.
   */
  if (L.y <= 0.02) { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }

  vec3 ground = vec3(uRegion.x + vUv.x * uRegion.z, uGroundY,
                     uRegion.y + vUv.y * uRegion.z);

  /* Enter and leave the slab along the ray, so every texel marches the same
     number of steps through the same amount of cloud regardless of sun angle
     — the optical depth grows with the slant path, which is the point. */
  float base = uGroundY + uAltitude;
  float top = base + uThickness;
  float t0 = (base - ground.y) / L.y;
  float t1 = (top - ground.y) / L.y;
  float span = max(t1 - t0, 0.0);
  if (span <= 0.0) { gl_FragColor = vec4(1.0, 0.0, 0.0, 1.0); return; }

  float step = span / float(SHADOW_STEPS);
  float tau = 0.0;
  for (int i = 0; i < SHADOW_STEPS; i++) {
    vec3 wp = ground + L * (t0 + step * (float(i) + 0.5));
    float hf = (wp.y - base) / max(uThickness, 1.0);
    vec4 w = sampleWeather(wp);
    /*
     * uCoverage, not coverageAt(dist). The distance ramp exists to thicken
     * the deck toward the horizon so it meets the ground in the picture; it is
     * a function of where the CAMERA is, and baking it into a world-space map
     * would make ground shadows slide about when the viewer turns around.
     *
     * Detail erosion off, same as the light march: it carves metre-scale
     * fringe that a 256-texel map cannot resolve and costs a 3D fetch a step.
     */
    tau += cloudDensityW(wp, hf, uCoverage, w, 0.0) * step;
  }

  /*
   * Beer-Lambert on the accumulated optical depth, scaled.
   *
   * The scale is not a fudge for the physics, it is the multiple scattering
   * the shadow does not march: most of what a cloud does to sunlight is
   * redirect it, and a good deal of that still arrives at the ground from
   * elsewhere in the deck. Taking the extinction at face value renders every
   * cumulus shadow as a black hole, which is not what standing under one looks
   * like.
   */
  float reach = exp(-tau * uShadowDensity);
  gl_FragColor = vec4(clamp(reach, 0.0, 1.0), 0.0, 0.0, 1.0);
}
`;

/* ---------------------------------------------------------------- clouds -- */
/** The march itself. Always compiled after `cloudField`, never instead of it. */
// language=GLSL
export const clouds = `
/* Takes both dist and cov: cov is threaded down to the taps so they stop
   recomputing it, but dist is still needed here for the tap-count LOD below. */
float lightMarch(vec3 wp, float hf, vec3 L, float dist, float cov, vec4 w) {
  float sum = 0.0;
  float step = max(uLightStepSize, 12.0);
  float t = 0.0;
  float taps = dist > 30000.0 ? 3.0 : float(LIGHT_TAPS);

  vec3 cone[6];
  cone[0] = vec3( 0.38, 0.24, -0.51);
  cone[1] = vec3(-0.45, 0.62,  0.27);
  cone[2] = vec3( 0.19, -0.34, 0.71);
  cone[3] = vec3(-0.72, -0.18, -0.32);
  cone[4] = vec3( 0.63, 0.55,  0.40);
  cone[5] = vec3(-0.11, -0.68, 0.55);

  for (int i = 0; i < LIGHT_TAPS; i++) {
    if (float(i) >= taps) break;
    float tm = t + step * 0.5;
    vec3 sp = wp + L * tm + cone[i] * (uConeSpread * tm);
    float shf = hf + (L.y * tm) / max(uThickness, 1.0);
    sum += cloudDensityW(sp, shf, cov, w, 0.0) * step;
    t += step;
    step *= 1.9;
  }

  // one long tap so towering clouds still shadow their own base
  float ft = t + uThickness * 0.55;
  sum += cloudDensityW(wp + L * ft, hf + (L.y * ft) / max(uThickness, 1.0), cov, w, 0.0)
       * uThickness * 0.15;

  return sum;
}

/* **Energy-normalised, then compressed.**

   phaseHG is a probability density: it integrates to 1 over the sphere, so its
   magnitude sits near 1/(4*PI) and its *range* is enormous — roughly sixty to
   one from backscatter to the forward lobe. Scaled by a flat gain (this was
   a bare x4) the forward lobe overshoots and clips to a flat white slab with no
   detail in it, while backscatter — the ordinary case, sun behind the viewer —
   stays near a tenth and reads dark. Too white AND too dark at once, which is
   what a range that wide looks like through a tone mapper, and no preset can
   tune its way out of it.

   So: divide by what an isotropic phase would return, which puts 1.0 at "evenly
   scattering cloud" and makes the number mean something, then mix partway back
   toward isotropic. That second step is not a fudge — real cloud gets its
   brilliance from light that has bounced many times, and multiply-scattered
   light is far less directional than a single HG lobe. The cap is for the sun
   directly behind a thin edge, where even the compressed lobe runs away. */
const float ISOTROPIC = 1.75 / (4.0 * PI);

/* **Painterly shading.**

   The signature of a hand-painted cloud is not its shape, it is that the light
   on it resolves into a few flat tones with drawn boundaries between them,
   rather than the continuous ramp a physical march produces. So the lighting
   factor is quantised into bands.

   Quantising here rather than on the final colour is what makes it stable:
   multiScatterEnergy is already energy-normalised (1.0 is an evenly scattering
   cloud), so the band edges land in the same places whatever the sun intensity
   or exposure — quantising HDR radiance instead would move the bands every
   time a preset changed brightness. */
float posterise(float e) {
  if (uPainterly < 0.001) return e;
  float steps = max(uPainterlySteps, 2.0);
  /* a soft edge on each band: hard steps alias badly under the temporal
     resolve, and a painted edge is a brush stroke, not a stair */
  float scaled = e * steps;
  float fl = floor(scaled);
  float frac = scaled - fl;
  float banded = (fl + smoothstep(0.5 - uPainterlyEdge, 0.5 + uPainterlyEdge, frac)) / steps;
  return mix(e, banded, uPainterly);
}

/* The three octave lobes depend only on cosT and uPhaseG, and both are fixed
   for a whole ray — yet they were recomputed at every lit sample, six phaseHG
   evaluations (a sqrt and a divide each) per sample per light. The compiler
   does not hoist them: the call sits inside two conditionals inside the march
   loop. Lifted here they cost six evaluations per PIXEL instead.
   Hand-unrolled rather than indexed, so nothing depends on the driver
   unrolling the loop to keep the component selects constant. */
vec3 phaseLobes(float cosT) {
  float c = 1.0;
  float lobe0 = min(mix(1.0, mix(phaseHG(cosT, uPhaseG * c),
    phaseHG(cosT, -uPhaseG * c * 0.45), 0.35) / ISOTROPIC, 0.35), 1.8);
  c *= 0.68;
  float lobe1 = min(mix(1.0, mix(phaseHG(cosT, uPhaseG * c),
    phaseHG(cosT, -uPhaseG * c * 0.45), 0.35) / ISOTROPIC, 0.35), 1.8);
  c *= 0.68;
  float lobe2 = min(mix(1.0, mix(phaseHG(cosT, uPhaseG * c),
    phaseHG(cosT, -uPhaseG * c * 0.45), 0.35) / ISOTROPIC, 0.35), 1.8);
  return vec3(lobe0, lobe1, lobe2);
}

/* Returns a scalar. It always did — the old signature built a vec3 out of one
   float, so all three channels carried the same number and every consumer
   (posterise especially) repeated the same arithmetic three times.
   The a/b sequence and the expression's association are kept exactly as the
   loop had them: reassociating float multiplies would change the last bits,
   and the point of this change is that it cannot move a pixel. */
float multiScatterEnergy(float dl, vec3 lobe) {
  float e = 0.0;
  float a = 1.0, b = 1.0;
  e += a * exp(-dl * b * uScatterAlbedo) * lobe.x;
  a *= 0.52; b *= 0.33;
  e += a * exp(-dl * b * uScatterAlbedo) * lobe.y;
  a *= 0.52; b *= 0.33;
  e += a * exp(-dl * b * uScatterAlbedo) * lobe.z;
  return e;
}

void main() {
  /* When amortizing, each fragment stands in for one texel of an NxN block of
     the history buffer, a different one every frame (uJitter, in texels). */
  vec2 histCoord = uBlock > 1.5
    ? floor(gl_FragCoord.xy) * uBlock + 0.5 + uJitter
    : gl_FragCoord.xy;
  vec2 ndc = (histCoord / uMarchRes) * 2.0 - 1.0;

  vec3 rd = normalize(uCamFwd
    + uCamRight * ndc.x * uTanHalfFov * uAspect
    + uCamUp * ndc.y * uTanHalfFov);

  float camAlt = max(uCamPos.y, 1.0);
  vec3 ro = vec3(0.0, R_GROUND + camAlt, 0.0);

  vec2 tb = raySphereH(camAlt, rd, uAltitude);
  vec2 tt = raySphereH(camAlt, rd, uAltitude + uThickness);
  vec2 tg = raySphereH(camAlt, rd, 0.0);

  float t0 = -1.0;
  float t1 = -1.0;
  if (camAlt < uAltitude) {
    t0 = tb.y;
    t1 = tt.y;
  } else if (camAlt < uAltitude + uThickness) {
    t0 = 0.0;
    t1 = (tb.x > 0.0) ? tb.x : tt.y;
  } else {
    if (tt.x > 0.0) {
      t0 = tt.x;
      t1 = (tb.x > 0.0) ? tb.x : tt.y;
    }
  }
  if (tg.x > 0.0 && tg.x < t0) { t0 = -1.0; }

  if (t0 < 0.0 || t1 <= t0) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  /* Nothing survives past the melt distance, so there is no point marching it. */
  t1 = min(t1, t0 + max(uHorizonMeltEnd * 1.6, 40000.0));

  /* And if the distance fade is total by the time the ray even ENTERS the
     deck, the whole march is erased on the way out — every sample it could
     gather is multiplied away below. The fade is monotonic in distance and
     firstHit is never nearer than t0, so testing t0 is conservative: whenever
     this fires the marched result would have been exactly (0,0,0,1) anyway.
     Fires on the presets that pair a saturating fade with a distant deck. */
  float fadeAmt = saturate1(uFogDensity * uHazeDensityScale * 0.85);
  float fadeDone = min(max(uHorizonMeltEnd, uHorizonMeltStart + 1.0),
                       max(uFogFarEnd, uFogFarStart + 1.0));
  if (fadeAmt >= 1.0 && t0 >= fadeDone) {
    gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0);
    return;
  }

  float dtFine = max(clamp(uThickness / 48.0, 24.0, 260.0), uBaseStepSize);
  float dtCoarse = dtFine * 4.0;
  float jitter = ign(histCoord + vec2(uFrame * 7.13, uFrame * 3.71)) * uDither;

  vec3 skyZen = textureLod(uSkyView, skyViewUV(vec3(0.0, 1.0, 0.0), uSunHoriz), 0.0).rgb * uSkyMultiScatter;
  vec3 skyHor = textureLod(uSkyView,
    skyViewUV(normalize(vec3(rd.x, 0.035, rd.z)), uSunHoriz), 0.0).rgb * uSkyMultiScatter;

  float cosSun  = dot(rd, uSunDir);
  float cosMoon = dot(rd, uMoonDir);
  /* Fixed for the whole ray — see phaseLobes. Evaluated after the early-outs
     above, so a ray that never reaches the deck pays nothing for them. */
  vec3 sunLobes  = phaseLobes(cosSun);
  vec3 moonLobes = phaseLobes(cosMoon);
  /* SUN_RADIANCE is a units fix, not a taste knob. uSunIntensity is authored
     against the sky-view LUT, where it behaves as an irradiance; fed straight
     into the volume integral it overshoots, and because the march conserves
     energy the excess cannot spread out — it saturates. Worst on grazing rays,
     which cross the most cloud, which is the white band along the horizon.

     The transmittance term is the missing physics that made warm clouds cost
     us a blue sky. Sunlight reaching a cloud has already crossed the
     atmosphere, and at a low sun that path removes almost all the blue — which
     is *why* real sunset clouds burn orange. Without it the march lit clouds
     with the raw disc colour, so the only way to warm them was to warm
     sun.color itself — and since the sky is lit by that same colour, warming
     the clouds drained the blue out of the whole dome. Reddening here instead
     leaves sun.color near-white where it belongs: the atmosphere does the
     tinting, separately for the clouds and for the sky.

     Normalised to its brightest channel, because the raw transmittance carries
     both the hue and the level, and at a 4-degree sun the level is brutal:
     measured 0.25 in red against 0.0003 in blue. Applied raw it is not a tint,
     it is an extinction — the deck goes dark and ends up lit only by ambient,
     which is neutral, which is how warm clouds turn grey. Taking the hue and
     leaving the level to sun.intensity keeps the authored brightness while the
     colour comes from physics. */
  vec3 sunTint = sampleTransmittance(uTransmittance,
                                     uAltitude + uThickness * 0.5, uSunDir.y);
  sunTint /= max(max(sunTint.r, max(sunTint.g, sunTint.b)), 1e-4);
  vec3 sunCol  = uSunColor * uSunIntensity * 0.35 * mix(vec3(1.0), sunTint, uSunTintStrength);
  vec3 moonCol = uMoonColor * uMoonIntensity * uMoonGain * 0.05;
  float sunUp  = uSunDir.y > -0.12 ? 1.0 : 0.0;
  float moonUp = (uSunDir.y < 0.06 && uMoonDir.y > -0.05) ? 1.0 : 0.0;

  vec3 L = vec3(0.0);
  float T = 1.0;
  float t = t0 + dtFine * jitter;
  float firstHit = -1.0;
  float emptyRun = 0.0;
  bool fine = false;

  /* Two-speed march: stride through empty air, drop to fine steps on contact.
     Step length also grows with distance so the budget spans the whole ray. */
  for (int i = 0; i < MAX_STEPS; i++) {
    if (t > t1 || T < 0.006) break;

    float grow = 1.0 + uStepConeFactor * (t - t0) * 9.0e-5;
    vec3 pp = ro + rd * t;
    vec3 wp = uCamPos + rd * t;
    float hf = (length(pp) - R_GROUND - uAltitude) / max(uThickness, 1.0);
    vec4 w = sampleWeather(wp);
    float cov = coverageAt(t);      // one per step, shared with every light tap

    if (!fine) {
      if (cloudDensityW(wp, hf, cov, w, 0.0) > 1.0e-6) {
        t = max(t - dtCoarse * grow, t0);
        fine = true;
        emptyRun = 0.0;
      } else {
        t += dtCoarse * grow;
      }
      continue;
    }

    float detailOn = t < uErosionMaxDist ? 1.0 : 0.0;
    float sigma = cloudDensityW(wp, hf, cov, w, detailOn);

    if (sigma > 1.0e-6) {
      if (firstHit < 0.0) firstHit = t;
      emptyRun = 0.0;

      float powder = mix(1.0, 1.0 - exp(-sigma * 260.0), uPowderStrength);
      float bottom = mix(1.0 - uBaseShadowStrength, 1.0,
        smoothstep(0.0, max(uBaseShadowHeight, 0.02), hf));

      vec3 sun = vec3(0.0);
      if (sunUp > 0.5) {
        sun = sunCol * posterise(multiScatterEnergy(lightMarch(wp, hf, uSunDir, t, cov, w), sunLobes)) * powder;
      }
      vec3 moon = vec3(0.0);
      if (moonUp > 0.5) {
        moon = moonCol * posterise(multiScatterEnergy(lightMarch(wp, hf, uMoonDir, t, cov, w), moonLobes)) * powder;
      }
      vec3 amb = mix(uGroundBounce * 26.0 + skyHor * 0.42, skyZen, saturate1(hf))
               * uAmbientIntensity * bottom;

      vec3 S = (sun + moon + amb) * sigma * uScatterAlbedo;
      float od = min(sigma * dtFine * grow, uMaxOpticalDepth * 6.0);
      float stepT = exp(-od);
      L += T * (S - S * stepT) / max(sigma, 1.0e-7);
      T *= stepT;
    } else {
      emptyRun += 1.0;
      if (emptyRun > 5.0) { fine = false; emptyRun = 0.0; }
    }

    t += dtFine * grow;
  }

  /* Painted colour is mixed on a palette, not measured: it carries further
     from grey than the physical result does. Applied to the accumulated cloud
     radiance only — the sky behind it is untouched. */
  if (uPainterly > 0.001) {
    float lum = dot(L, vec3(0.2126, 0.7152, 0.0722));
    vec3 rich = mix(vec3(lum), L, 1.0 + uPainterlySaturation);
    L = max(mix(L, rich, uPainterly), vec3(0.0));
  }

  // Distance fade: clouds melt into the sky near the horizon and far away.
  float d = firstHit < 0.0 ? t1 : firstHit;
  float melt = smoothstep(uHorizonMeltStart, max(uHorizonMeltEnd, uHorizonMeltStart + 1.0), d);
  float far  = smoothstep(uFogFarStart, max(uFogFarEnd, uFogFarStart + 1.0), d);
  float fade = saturate1(max(melt, far) * saturate1(uFogDensity * uHazeDensityScale * 0.85));

  L *= (1.0 - fade);
  T = mix(T, 1.0, fade);

  gl_FragColor = vec4(max(L, vec3(0.0)), saturate1(T));
}
`;

/* ------------------------------------------------------ temporal resolve -- */
/* Folds the jittered low-res march into a full-resolution history buffer.
   Reprojection treats the cloud deck as a thin shell, which lets the previous
   frame be sampled without a depth buffer. */
// language=GLSL
export const cloudResolve = `
uniform sampler2D uSmall;
uniform sampler2D uHistory;
uniform vec2  uSmallTexel;
uniform vec2  uJitter;
uniform float uHistoryValid;
uniform float uBlend;
uniform float uBlock;
uniform vec3  uDrift;

uniform vec3  uCamPos;
uniform vec3  uCamRight;
uniform vec3  uCamUp;
uniform vec3  uCamFwd;
uniform float uTanHalfFov;
uniform float uAspect;

uniform vec3  uPrevCamPos;
uniform vec3  uPrevRight;
uniform vec3  uPrevUp;
uniform vec3  uPrevFwd;
uniform float uPrevTanHalfFov;
uniform float uPrevAspect;

uniform float uAltitude;
uniform float uThickness;
varying vec2 vUv;

/* The march buffer read where history cannot be: between this frame's samples.
   Each marched texel is the sky at ONE texel of its block (uJitter), so this
   interpolates between those positions rather than between block centres —
   it returns a sample exactly at the texel it was marched for, and a blend of
   the four nearest samples anywhere else. The march buffer is nearest-filtered
   (the temporal path below needs its texels unmixed), hence the four taps. */
vec4 marchBetween() {
  vec2 s = (floor(gl_FragCoord.xy) - uJitter) / uBlock;
  vec2 i = floor(s);
  vec2 f = s - i;
  vec2 uv = (i + 0.5) * uSmallTexel;
  vec4 a = texture2D(uSmall, uv);
  vec4 b = texture2D(uSmall, uv + vec2(uSmallTexel.x, 0.0));
  vec4 c = texture2D(uSmall, uv + vec2(0.0, uSmallTexel.y));
  vec4 d = texture2D(uSmall, uv + uSmallTexel);
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec4 cur = texture2D(uSmall, vUv);

  float isSlot =
    (abs(mod(floor(gl_FragCoord.x), uBlock) - uJitter.x) < 0.5 &&
     abs(mod(floor(gl_FragCoord.y), uBlock) - uJitter.y) < 0.5) ? 1.0 : 0.0;
  float weight = mix(uBlend, 1.0, isSlot);

  if (uHistoryValid > 0.5) {
    vec2 ndc = vUv * 2.0 - 1.0;
    vec3 rd = normalize(uCamFwd
      + uCamRight * ndc.x * uTanHalfFov * uAspect
      + uCamUp * ndc.y * uTanHalfFov);

    float camAlt = max(uCamPos.y, 1.0);
    float hMid = uAltitude + uThickness * 0.5;
    vec2 tm = raySphereH(camAlt, rd, hMid);
    float t = camAlt < hMid ? tm.y : tm.x;
    if (t < 1.0) t = max(hMid - camAlt, 1000.0) * 3.0;

    /* Where that piece of cloud WAS, not where this point of the shell was.

       The cloud field is sampled at (world + wind offset), with the base
       volume slid along its vertical by the evolution, so its features travel
       against both: what is at P now stood at P + uDrift when the history was
       marched. Reprojecting the fixed point instead leaves every texel showing
       the sky as it was at its own last turn, up to N*N frames ago, and a
       cloud edge moving across them breaks into the block's stipple. Following
       the drift, the history lines up with what the march would draw now, and
       only the changes in shape are left to settle. (The base shapes move at
       exactly this rate; the weather map behind them slower and the erosion
       detail at its own, which is second order.) */
    vec3 v = (uCamPos + rd * t + uDrift) - uPrevCamPos;
    float z = dot(v, uPrevFwd);
    if (z > 1.0) {
      vec2 p = vec2(
        (dot(v, uPrevRight) / (z * uPrevTanHalfFov * uPrevAspect)) * 0.5 + 0.5,
        (dot(v, uPrevUp) / (z * uPrevTanHalfFov)) * 0.5 + 0.5);
      if (p.x > 0.0 && p.x < 1.0 && p.y > 0.0 && p.y < 1.0) {
        vec4 hist = texture2D(uHistory, p);

        /* Neighbourhood clamp stops disoccluded pixels smearing. The box is
           widened so genuine sub-pixel detail can still accumulate. */
        vec4 c1 = texture2D(uSmall, vUv + vec2(uSmallTexel.x, 0.0));
        vec4 c2 = texture2D(uSmall, vUv - vec2(uSmallTexel.x, 0.0));
        vec4 c3 = texture2D(uSmall, vUv + vec2(0.0, uSmallTexel.y));
        vec4 c4 = texture2D(uSmall, vUv - vec2(0.0, uSmallTexel.y));
        vec4 mn = min(min(cur, c1), min(c2, min(c3, c4)));
        vec4 mx = max(max(cur, c1), max(c2, max(c3, c4)));
        vec4 mid = (mn + mx) * 0.5;
        vec4 ext = (mx - mn) * 0.62 + 0.012;
        hist = clamp(hist, mid - ext, mid + ext);

        gl_FragColor = mix(hist, cur, weight);
        return;
      }
    }
  }

  /* No usable history (the first frames, or a part of the sky that was off
     screen): this frame's samples alone, interpolated. Nearest would do, and
     did, but it shows the blocks until every texel has had its turn. */
  gl_FragColor = marchBetween();
}
`;
