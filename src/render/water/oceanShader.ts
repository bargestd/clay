// Ocean shaders (High and Ultra): a GLSL port of the gpuocean project's wave model (shaders/wave_common.wgsl,
// ocean.wgsl, atmosphere.wgsl's water volume), fitted into a MeshStandardMaterial so the sea takes the scene's sun,
// shadows, sky environment, haze and post chain like everything else.
// From gpuocean: layered directional sampling of the blended wave-field texture (heights and choppy displacement in the
// vertex shader, slopes and the displacement Jacobian per pixel), capillary ripples concentrated on the wave fronts, the
// camera-centred warped grid, analytic per-layer attenuation by footprint instead of mips, the whitecap cut matched to
// the Jacobian's distribution, the photographic foam plates eroded by coverage, and Beer-Lambert water colour.
// Not from gpuocean (its shore is a swash simulation along one authored coastline): the shore here comes from the
// terrain's own data. The sea bed is the heightmap (it shelves 1:50 off the coast, so depth is also distance from
// shore) with the coast model's beach; a swell rides its isobaths shorewards, breaks into bores inside the breaker
// depth, and the water level at the shore rises and falls in step with them.
// What the footprint attenuation removes from the normals comes back as roughness, so from the air the sun's glitter
// widens instead of the sea turning into a mirror.
import { COAST, EDGE_FADE } from '../../gen/terrainSampler';
import { HAZE_FOG, HAZE_PARS } from '../materials';
import { COAST_FIELD_GLSL } from '../terrain';

const f1 = (v: number) => v.toFixed(4);
/** wave layers compiled into the loops (the quality's layer count is a uniform below this) */
export const MAX_LAYERS = 8;
export const CAP_LAYERS = 6;

/** shared by both stages: the wave layers, the sea bed, the shore swell */
const COMMON = /* glsl */ `
  uniform vec2 uSnap;            // world xz of the grid's centre (the mesh sits there)
  uniform sampler2D uWaveTex;    // blended gravity-wave field: height, displacement, dh/du, dh/dv
  uniform sampler2D uCapTex;     // blended capillary field: height, -, dh/du, dh/dv
  uniform vec4 uLayA[${MAX_LAYERS}];   // direction xy, 1 / tile size, amplitude
  uniform vec4 uLayB[${MAX_LAYERS}];   // uv scroll (relative to uSnap), slope variance
  uniform float uNumLayers;
  uniform vec4 uWave;            // choppiness, 1 / amplitude, displacement gradient per uv, height gradient per uv
  uniform vec2 uLean;
  uniform sampler2D uBedD;       // sea bed (m), detail and ring heightmaps as half floats
  uniform sampler2D uBedR;
  uniform vec4 uDRect;           // x0, y1, 1 / res
  uniform vec4 uRRect;
  uniform vec4 uDB;              // detail domain x0, y0, x1, y1
  ${COAST_FIELD_GLSL}           // coast field: signed distance to the waterline in x
  uniform vec4 uShore;           // crests per sqrt(m) of depth, time / period, breaker depth, depth where the swell shows
  uniform vec4 uShoreAmp;        // swell height, swash amplitude, depth the open-sea waves fade below, foam decay behind a bore

  vec2 layerUV(vec2 rel, int i) {
    vec4 l = uLayA[i];
    return vec2(dot(rel, l.xy), dot(rel, vec2(-l.y, l.x))) * l.z + uLayB[i].xy;
  }
  // bicubic B-spline in four bilinear taps: the shore swell's crests follow this field's contours, and the kinks of a
  // bilinear lookup would show in them
  float bedTex(sampler2D t, vec4 rect, vec2 p) {
    vec2 sz = vec2(textureSize(t, 0));
    vec2 f = vec2(p.x - rect.x, rect.y - p.y) * rect.z - 0.5;
    vec2 i = floor(f), x = f - i, x2 = x * x, x3 = x2 * x;
    vec2 w0 = (1.0 - 3.0 * x + 3.0 * x2 - x3) / 6.0, w1 = (4.0 - 6.0 * x2 + 3.0 * x3) / 6.0, w3 = x3 / 6.0;
    vec2 s0 = w0 + w1, s1 = 1.0 - s0;
    vec2 a = (i - 0.5 + w1 / s0) / sz, b = (i + 1.5 + w3 / s1) / sz;
    return (textureLod(t, a, 0.0).r * s0.x + textureLod(t, vec2(b.x, a.y), 0.0).r * s1.x) * s0.y
         + (textureLod(t, vec2(a.x, b.y), 0.0).r * s0.x + textureLod(t, b, 0.0).r * s1.x) * s1.y;
  }
  // the ground under the sea at local (east, north): the heightmaps as the terrain blends them, then the coast model's
  // beach (TerrainSampler coastModel without the bluffs, which only shape land). Land is capped (water.worker.ts).
  float seaBed(vec2 p) {
    float e = min(min(p.x - uDB.x, uDB.z - p.x), min(p.y - uDB.y, uDB.w - p.y));
    float h;
    if (e <= 0.0) h = bedTex(uBedR, uRRect, p);
    else {
      h = bedTex(uBedD, uDRect, p);
      if (e < ${EDGE_FADE.toFixed(1)}) {
        float k = e / ${EDGE_FADE.toFixed(1)};
        h = mix(bedTex(uBedR, uRRect, p), h, k * k * (3.0 - 2.0 * k));
      }
    }
    if (uCoastR.w > 0.5) {
      vec2 ca = coastAtlas(vec2(p.x - uCoastR.x, uCoastR.y - p.y) * uCoastR.z);
      if (ca.x >= 0.0) {
        float dw = textureLod(uCoast, ca / vec2(textureSize(uCoast, 0)), 0.0).x;
        float ce = min(min(p.x - uCoastB.x, uCoastB.z - p.x), min(p.y - uCoastB.y, uCoastB.w - p.y));
        float wb = (1.0 - smoothstep(${f1(COAST.beachIn)}, ${f1(COAST.beachOut)}, abs(dw))) * smoothstep(0.0, ${f1(COAST.edge)}, ce);
        h = mix(h, dw > 0.0 ? dw * ${f1(COAST.up)} : dw * ${f1(COAST.down)}, wb);
      }
    }
    return h;
  }
  // open-sea waves lose height over the shelf's last metres and die at the waterline
  float shoal(float depth) {
    return mix(0.3, 1.0, smoothstep(0.5, uShoreAmp.z, depth)) * smoothstep(0.0, 0.4, depth);
  }
  // slow alongshore wander of the swell's phase (unit variance, features of a few hundred metres)
  float shoreWander(vec2 pw) { return textureLod(uCapTex, pw * (1.0 / 3500.0), 0.0).x; }
  // The swell near the shore, in whole waves: it rides the isobaths (c = sqrt(g h), so equal steps of sqrt(depth) are
  // equal travel times) and moves shorewards with time. An integer phase is a crest.
  float shorePhase(float depth, float wander) {
    return uShore.x * sqrt(max(depth, 0.0)) + uShore.y + 0.3 * wander;
  }
  // height of the shore swell (m) and its derivative by phase: peaked crests that grow over the shelf up to the breaker
  // depth and spend themselves between there and the waterline
  vec2 shoreWave(float phi, float depth) {
    float env = uShoreAmp.x * smoothstep(uShore.w, uShore.z, depth) * smoothstep(0.0, uShore.z * 0.6, depth);
    float a = 6.2832 * phi, e = exp(2.2 * (cos(a) - 1.0));
    return env * vec2(e - 0.29, -13.823 * sin(a) * e);
  }
  // the water level at the shore: up as a bore arrives (phase 0 at zero depth), then draining back
  float swash(float wander) {
    float u = fract(uShore.y + 0.3 * wander);
    return uShoreAmp.y * smoothstep(0.0, 0.16, u) * (1.0 - smoothstep(0.16, 0.85, u));
  }`;

const VERT_PARS = /* glsl */ `
  uniform vec4 uWarp;            // cell (m), radius of the uniform cells (m), growth per cell beyond, growing cells
  uniform float uCurv;
  varying vec3 vRel;             // displaced position relative to uSnap
  varying vec2 vGrid;            // rest position relative to uSnap: anchors the wave sampling and the foam
  ${COMMON}
  // The lattice is static and uniform; it is mapped around the camera with a radial warp, identity out to uWarp.y,
  // then cells growing geometrically out to the far plane. The centre snaps to the lattice pitch so near vertices sit
  // on a fixed world lattice (no swimming); far vertices slide with the camera, which is invisible because every field
  // they sample is a function of world position.
  vec3 warpVertex(vec2 p) {
    float r = length(p);
    if (r <= uWarp.y) return vec3(p, uWarp.x);
    float k = min((r - uWarp.y) / uWarp.x, uWarp.w);
    float g = pow(uWarp.z, k);
    float rw = uWarp.y + uWarp.x * (g - 1.0) / (uWarp.z - 1.0);
    return vec3(p * (rw / r), uWarp.x * g);
  }
  // height and horizontal displacement of the open-sea waves
  vec3 sampleWaves(vec2 rel, float cell) {
    float height = 0.0;
    vec2 disp = vec2(0.0);
    for (int i = 0; i < ${MAX_LAYERS}; i++) {
      if (float(i) >= uNumLayers) break;
      vec4 l = uLayA[i];
      // The noise is band-limited, so a smooth attenuation on the layer's texel footprint stands in for mip filtering:
      // coarse cells fade the layer out instead of aliasing vertex heights. The cutoff sits well below the band's
      // Nyquist: with fewer than ~5 vertices per wave the geometry reads as polygons, so the height dies early and the
      // fragment normals carry the detail.
      float att = 1.0 - smoothstep(2.0, 6.0, cell * l.z * uWave.w);
      vec4 s = textureLod(uWaveTex, layerUV(rel, i), 0.0);
      height += l.w * s.x * att;
      disp += (uWave.x * l.w * s.y * att) * l.xy;
    }
    // forward displacement through a convex ramp of crest-relative height: only tall crests lean
    float eta = max(height * uWave.y, 0.0);
    disp += uLean * (eta * eta / (1.0 + eta) / uWave.y);
    return vec3(height, disp);
  }`;

const VERT_BEGIN = /* glsl */ `
  vec3 wv = warpVertex(position.xz * uWarp.x);
  vec2 rel = wv.xy;
  vec2 pw = rel + uSnap;
  float bedH = seaBed(vec2(pw.x, -pw.y));
  vec3 wav = sampleWaves(rel, wv.z) * shoal(-bedH);
  // the shore swell and the swash need a few vertices per wave
  float wander = shoreWander(pw);
  float shoreAtt = 1.0 - smoothstep(4.0, 12.0, wv.z);
  float y = wav.x + shoreAtt * (shoreWave(shorePhase(-bedH, wander), -bedH).x + swash(wander) * (1.0 - smoothstep(0.2, 1.2, -bedH)));
  vec3 transformed = vec3(rel.x + wav.y, y, rel.y + wav.z);
  vRel = transformed;
  vGrid = rel;
  { vec2 d = transformed.xz + uSnap - cameraPosition.xz; transformed.y -= uCurv * dot(d, d); }`;

const FRAG_PARS = /* glsl */ `
  uniform vec4 uCapA[${CAP_LAYERS}];
  uniform vec4 uCapB[${CAP_LAYERS}];
  uniform vec4 uWave2;           // capillary gradient per uv, ripple bias, dominant wavenumber, detail range scale
  uniform vec4 uFoam;            // whitecap threshold (Jacobian), foam lifetime (s), opacity, micro slope variance
  uniform mediump sampler2DArray uPlates;      // foam density: sparse lace, mid sheets, dense raft
  uniform vec4 uPlate;           // lace low / high, crest start / full (coverage ramp)
  uniform vec4 uPlate2;          // 1 / tile size, drift (m), flow stretch, crest scale
  uniform vec2 uPlateOff[3];
  uniform float uPlateTexels;
  uniform vec4 uBody;            // turbidity offshore, chlorophyll, crest glow, wet-ground albedo factor
  uniform vec4 uBody2;           // turbidity inshore, depth by which the water has cleared (m), deep-water reflectance, 1: no reflections
  uniform vec4 uCaust;           // caustic strength, cell scale, time, -
  uniform vec3 uSunDir;
  uniform vec3 uSunL;
  uniform sampler2D uMacC;       // the ground as photographed (Sentinel-2): detail domain and ring
  uniform sampler2D uMacR;
  uniform vec4 uRB;
  uniform float uMacSat;
  uniform vec3 uMacWarm;
  uniform float uDebug;
  ${HAZE_PARS}
  varying vec3 vRel;
  varying vec2 vGrid;
  ${COMMON}

  // --- water volume (gpuocean atmosphere.wgsl) ---
  // Per-channel extinction of clear sea water [1/m]: red dies within a couple of metres, blue-green carries.
  // Chlorophyll absorbs blue and red and leaves green, turning coastal water from blue toward jade; turbidity is
  // suspended sediment, which scatters every channel and shortens sight lines without much changing the hue.
  vec3 waterSigma(float turbidity, float chlorophyll) {
    return (vec3(0.25, 0.04, 0.02) + vec3(0.020, 0.004, 0.085) * chlorophyll) * (1.0 + 3.5 * turbidity);
  }
  vec3 waterHue(float turbidity, float chlorophyll) {
    vec3 hue = mix(vec3(0.09, 0.34, 0.46), vec3(0.17, 0.38, 0.19), clamp(chlorophyll / 1.5, 0.0, 1.0));
    // sediment is lit from every direction at once, so murk reads paler
    return mix(hue, vec3(0.34, 0.38, 0.32), 0.5 * clamp(turbidity, 0.0, 1.0));
  }
  // caustic web on the bed: bright filaments along the zero-crossing lines of two drifting noise fields
  float causticWeb(vec2 xz) {
    float cs = textureLod(uCapTex, xz / (13.0 * uCaust.y) + vec2(0.023, 0.011) * uCaust.z, 0.0).x
             + textureLod(uCapTex, xz / (8.7 * uCaust.y) + vec2(-0.017, 0.019) * uCaust.z, 0.0).x;
    return pow(max(0.0, 1.0 - 0.6 * abs(cs)), 4.0);
  }

  struct NormalSample {
    vec3 n;
    float jac;       // horizontal displacement Jacobian: the breaking measure, band-attenuated like the rendered waves
    float sigma;     // standard deviation of jac - 1 over the layers, with the rendered attenuation
    float sigmaP;    // and without it (the physical value)
    float lost;      // slope variance the attenuation took out of the normals
  };
  NormalSample surfaceNormal(vec2 xz, float dist, float eta, float hScale, float mpp, vec2 shoreSlope) {
    vec3 dPx = vec3(1.0, 0.0, 0.0), dPz = vec3(0.0, 0.0, 1.0);
    float varC = 0.0, varP = 0.0, lost = 0.0;
    for (int i = 0; i < ${MAX_LAYERS}; i++) {
      if (float(i) >= uNumLayers) break;
      vec4 l = uLayA[i];
      vec2 dir = l.xy;
      float invL = l.z;
      // texels per pixel against the band's wavelength: the same band-limited-noise argument as in the vertex shader
      float att = 1.0 - smoothstep(5.0, 14.0, mpp * invL * uWave.w);
      float cAmpP = uWave.x * l.w * hScale * uWave.z * invL;
      varP += cAmpP * cAmpP;
      lost += (1.0 - att * att) * hScale * hScale * uLayB[i].z;
      // (a layer whose waves are under a pixel only leaves its roughness; no need to fetch it)
      if (att <= 0.0) continue;
      float amp = l.w * att * hScale;
      vec4 s = textureLod(uWaveTex, layerUV(xz, i), 0.0);
      vec2 duvdx = vec2(dir.x, -dir.y) * invL, duvdz = vec2(dir.y, dir.x) * invL;
      vec2 grad = s.zw * uWave.w;
      // D is the cumsum of h along u with sign and scale baked into the gradient factor, so dD/du = h * uWave.z
      float dDdu = uWave.x * amp * s.x * uWave.z;
      dPx += vec3(dir.x * dDdu * duvdx.x, amp * dot(grad, duvdx), dir.y * dDdu * duvdx.x);
      dPz += vec3(dir.x * dDdu * duvdz.x, amp * dot(grad, duvdz), dir.y * dDdu * duvdz.x);
      float cAmp = uWave.x * amp * uWave.z * invL;
      varC += cAmp * cAmp;
    }
    float leanSlope = (eta * eta + 2.0 * eta) / ((1.0 + eta) * (1.0 + eta));
    dPx += vec3(uLean.x * leanSlope * dPx.y, 0.0, uLean.y * leanSlope * dPx.y);
    dPz += vec3(uLean.x * leanSlope * dPz.y, 0.0, uLean.y * leanSlope * dPz.y);
    float jac = dPx.x * dPz.z - dPz.x * dPx.z;
    // Ripples concentrate where the long waves strain the surface: orbital convergence (near crests) with the peak
    // shifted toward the front face. Layers 0-2 are isotropic wind ripples (weak bias); layers 3-5 are anisotropic
    // parasitic ripples following the gravity waves.
    vec2 d0 = uLayA[0].xy;
    float front = smoothstep(0.0, 0.15, -(dPx.y * d0.x + dPz.y * d0.y));
    float squeeze = smoothstep(0.0, 0.3, 2.0 - dPx.x - dPz.z);
    float conc = front + squeeze;
    float fade = clamp(1.0 - dist / (150.0 * uWave2.w), 0.0, 1.0);
    float isoScale = mix(1.0, conc, uWave2.y * 0.4) * fade, anisoScale = mix(1.0, conc, uWave2.y) * fade;
    for (int i = 0; i < ${CAP_LAYERS}; i++) {
      if (fade <= 0.0) { lost += uCapB[i].z; continue; }
      vec4 l = uCapA[i];
      vec2 dir = l.xy;
      float invL = l.z;
      vec2 uvc = vec2(dot(xz, dir), dot(xz, vec2(-dir.y, dir.x))) * invL + uCapB[i].xy;
      vec4 s;
      float amp, att;
      if (i < 3) {
        s = textureLod(uCapTex, uvc, 0.0);
        att = 1.0 - smoothstep(5.0, 14.0, mpp * invL * uWave2.x);
        amp = isoScale * l.w * uWave2.x * att;
      } else {
        s = textureLod(uWaveTex, uvc, 0.0);
        att = 1.0 - smoothstep(5.0, 14.0, mpp * invL * uWave.w);
        amp = anisoScale * l.w * uWave.w * att;
      }
      vec2 grad = s.zw * amp;
      dPx.y += dot(grad, vec2(dir.x, -dir.y) * invL);
      dPz.y += dot(grad, vec2(dir.y, dir.x) * invL);
      lost += (1.0 - fade * fade * att * att) * uCapB[i].z;
    }
    dPx.y += shoreSlope.x;
    dPz.y += shoreSlope.y;
    return NormalSample(normalize(cross(dPz, dPx)), jac, sqrt(varC), sqrt(varP), lost);
  }

  // Foam density at a point, built from the three plates. They span the coverage ramp (lace between dark water, broken
  // sheets with holes and flow edges, near-solid raft), and the same coverage that picks between them also sets the
  // erosion threshold, so plate and cut always agree. Their densities are blended and the result eroded once: eroding
  // each and cross-fading the masks would leave half-grey ghost foam wherever two overlap.
  // sc enlarges the tiles (see the octaves in the main shader); o0..o2 are the plates' uv offsets for xz
  float foamPlate(vec2 xz, vec2 o0, vec2 o1, vec2 o2, float sc, vec2 flow, float cover, float lod) {
    float s = uPlate2.x * sc, drift = uPlate2.y;
    // sparse never drifts: it is the residue and has to stay locked to the water it was left on
    float sparse = textureLod(uPlates, vec3(xz * s + o0, 0.0), lod).r;
    // mid stretches along the flow only (it already carries flow streaks photographically)
    float along = dot(xz, flow) / uPlate2.z + drift, across = dot(xz, vec2(-flow.y, flow.x));
    float mid = textureLod(uPlates, vec3(vec2(along, across) * s + o1, 1.0), lod).r;
    // the raft on a fresh crest visibly churns, so it drifts faster; 2.2 keeps it finer than the lace
    float dense = textureLod(uPlates, vec3((xz + flow * (drift * 1.7)) * (s * 2.2 / uPlate2.w) + o2, 2.0), lod).r;
    return mix(mix(sparse, mid, smoothstep(uPlate.x, uPlate.y, cover)), dense, smoothstep(uPlate.z, uPlate.w, cover));
  }
  float whash(float n) { return fract(sin(n * 127.1) * 43758.5453); }
  float wlum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }`;

/** far-foam calibration: extra crest passages counted per foam lifetime (gpuocean ocean.wgsl SWEEP_K) */
const SWEEP_K = 1.2;

const FRAG_MAP = /* glsl */ `
  vec3 wpos = vRel + vec3(uSnap.x, 0.0, uSnap.y);
  vec2 pl = vec2(wpos.x, -wpos.z);                    // local east, north
  vec3 toCam = cameraPosition - wpos;
  float dist = length(toCam);
  vec3 V = toCam / dist;
  float mpp = length(fwidth(vGrid));                  // pixel footprint (m)
  float bedH = seaBed(pl);
  float depth = -bedH;
  // ---- the shore swell: its slope from the phase's world gradient (screen derivatives solved for x, z), faded where
  // the crests come closer than a few pixels
  float wander = shoreWander(wpos.xz);
  float phi = shorePhase(depth, wander);
  vec2 gphi;
  {
    vec2 dx = dFdx(vRel.xz), dy = dFdy(vRel.xz);
    float fx = dFdx(phi), fy = dFdy(phi), det = dx.x * dy.y - dx.y * dy.x;
    gphi = abs(det) > 1e-12 ? vec2(fx * dy.y - fy * dx.y, fy * dx.x - fx * dy.x) / det : vec2(0.0);
    gphi *= min(1.0, 0.5 / max(length(gphi), 1e-6));      // (a crest every 2 m at the very least: the depth's creases)
  }
  float crestPx = length(gphi) * mpp;                 // waves per pixel
  vec2 sw = shoreWave(phi, depth);
  float hs = shoal(depth);
  NormalSample ns = surfaceNormal(vGrid, dist, max(vRel.y * uWave.y, 0.0), hs, mpp, sw.y * gphi * (1.0 - smoothstep(0.1, 0.3, crestPx)));
  // ---- water column; a thin one blends towards the wet ground's own flat normal
  float column = max(vRel.y - bedH, 0.0);
  float waterM = smoothstep(0.02, 0.10, column);
  vec3 nW = normalize(mix(vec3(0.0, 1.0, 0.0), ns.n, waterM));
  nW = normalize(nW + V * max(0.03 - dot(nW, V), 0.0));    // facets turned away at grazing angles face the eye edge-on
  float fresnel = 0.02 + 0.98 * pow(1.0 - max(dot(nW, V), 0.0), 5.0);
  // ---- whitecaps: an instantaneous stand-in from the wave field itself. jac - 1 is ~Gaussian, so the probability of
  // crossing the breaking threshold follows from sigmaP, the crest passages within the foam lifetime amplify it into
  // the swept coverage, and the current field is cut at its own quantile of that coverage: the area matches by
  // construction, placed on the most compressed spots. The value keeps varying across its covered region (a soft
  // exponential saturation), because the erosion below reads it as a pattern threshold.
  float sigmaR = max(ns.sigma, 1e-4);
  float pGen = 1.0 / (1.0 + exp(-1.702 * (uFoam.x - 1.0) / max(ns.sigmaP, 1e-4)));
  float period = 6.2832 / sqrt(9.81 * uWave2.z);
  float cover = clamp(1.0 - pow(1.0 - pGen, 1.0 + ${SWEEP_K.toFixed(1)} * uFoam.y / period), 1e-4, 0.6);
  float zQ = -log(1.0 / cover - 1.0) / 1.702;
  float zNow = (ns.jac - 1.0) / sigmaR;
  float tailW = 1.0 / (1.0 + abs(zQ));
  float resolved = smoothstep(0.02, 0.2, ns.sigma / max(ns.sigmaP, 1e-4));
  float caps = clamp(0.48 + 0.45 * (1.0 - exp((zNow - zQ + 0.28) / tailW)), 0.0, 1.0) * resolved * smoothstep(0.3, 1.5, depth);
  // ---- the surf: a bore is a crest inside the breaker depth, white at its front and trailing foam behind it; between
  // bores the foam they left thins out seawards. The front is scalloped (it never breaks all along at once) and the
  // line is broken into stretches, wave by wave.
  float inShore = smoothstep(0.0, 0.1, depth);
  float broken = smoothstep(uShore.z, uShore.z * 0.72, depth) * inShore;
  float bore = 0.0, wash = 0.0;
  if (broken > 0.0) {
    float phiF = phi + 0.10 * textureLod(uCapTex, wpos.xz * (1.0 / 420.0), 0.0).x + 0.04 * textureLod(uCapTex, wpos.xz * (1.0 / 95.0), 0.0).x;
    float fr = fract(phiF);
    float aa = clamp(crestPx * 1.5, 0.004, 0.5);
    float wid = floor(phiF + aa * 0.5);
    float stretch = smoothstep(-0.9, 0.5, textureLod(uCapTex, wpos.xz * (1.0 / 700.0) + vec2(whash(wid), whash(wid + 7.0)), 0.0).x);
    // the roller itself, then what it leaves
    float roller = max(1.0 - smoothstep(0.0, 0.07, fr), smoothstep(1.0 - aa, 1.0, fr));
    float trail = 0.78 * exp(-fr * uShoreAmp.w);
    float apart = 1.0 - smoothstep(0.35, 0.9, crestPx);
    bore = broken * stretch * max(roller, trail) * apart;
    // the surf seen from too far to tell its bores apart: their mean
    wash = 0.40 * smoothstep(uShore.z * 0.8, 0.12, depth) * inShore + 0.3 * broken * (1.0 - apart);
  }
  float coverF = max(caps, max(bore, wash));
  // ---- erosion by the plates: as the coverage falls the threshold rises through the pattern, so patches fragment
  // from their thin parts first. The plates are sampled an octave of 8 coarser each time a pixel comes to cover too
  // many of their bubbles (lace is much the same at any scale), so foam keeps its broken edge from the air; only
  // beyond the last octave does the mask follow the coverage itself.
  vec2 flow = uLayA[0].xy;
  float plateLod = max(log2(max(mpp * uPlate2.x, 1e-6) * uPlateTexels), 0.0);
  float oct = max(plateLod - 2.0, 0.0) / 3.0, octK = min(floor(oct), 2.0), octF = clamp(oct - octK, 0.0, 1.0);
  float lodA = max(plateLod - 3.0 * octK, 0.0);
  // (the lowest density in a plate passes the cut from a coverage of 0.05; below that there is nothing to erode)
  float pat = 0.0;
  if (coverF > 0.04 || column < 0.08) {
    pat = octK < 0.5 ? foamPlate(vGrid, uPlateOff[0], uPlateOff[1], uPlateOff[2], 1.0, flow, coverF, lodA)
      : foamPlate(wpos.xz, vec2(0.0), vec2(0.0), vec2(0.0), pow(0.125, octK), flow, coverF, lodA);
    if (octF > 0.0) pat = mix(pat, foamPlate(wpos.xz, vec2(0.0), vec2(0.0), vec2(0.0), pow(0.125, octK + 1.0), flow, coverF, max(lodA - 3.0, 0.0)), octF);
  }
  float maskNear = smoothstep(0.0, 0.15, pat - (1.05 - 1.15 * coverF));
  float foamMask = mix(maskNear, smoothstep(0.25, 0.85, coverF), smoothstep(2.0, 4.0, lodA - 3.0 * octF));
  // the lip of the swash: a thin column carries a bright rim where the shore swell is at work
  float rim = smoothstep(0.07, 0.0, column) * smoothstep(0.0, 0.012, column) * smoothstep(-0.6, 0.3, depth) * step(0.01, uShoreAmp.y);
  foamMask = min(foamMask + rim * (0.55 + 0.45 * pat), 1.0) * uFoam.z;
  float patLit = pat * foamMask;
  // ---- the body of the water: the bed seen along the refracted ray through per-channel Beer-Lambert extinction (+1.4
  // is the sun-side path per metre of column), over the colour a deep column converges to. The bed is the ground as
  // photographed, wetted: the shallows keep the real shore's colour, and a film on the beach is wet sand.
  vec3 refr = refract(-V, nW, 0.752);
  float lateral = min(1.0 / max(-refr.y, 0.05), 3.0);
  // silt is stirred up in the shallows and settles out over the shelf
  float turb = mix(uBody2.x, uBody.x, smoothstep(0.5, uBody2.y, depth));
  vec3 sigma = waterSigma(turb, uBody.y);
  vec3 trans = exp(-sigma * column * (lateral + 1.4));
  vec2 dUv = vec2((pl.x - uDB.x) / (uDB.z - uDB.x), (uDB.w - pl.y) / (uDB.w - uDB.y));
  vec2 rUv = vec2((pl.x - uRB.x) / (uRB.z - uRB.x), (uRB.w - pl.y) / (uRB.w - uRB.y));
  float eD = min(min(pl.x - uDB.x, uDB.z - pl.x), min(pl.y - uDB.y, uDB.w - pl.y));
  vec3 mac = mix(texture(uMacR, rUv).rgb, texture(uMacC, dUv).rgb, smoothstep(0.0, 300.0, eD));
  mac = max(mix(vec3(wlum(mac)), mac, uMacSat), 0.0) * uMacWarm;
  vec3 bed = mac * mix(1.0, uBody.w, smoothstep(0.0, 0.05, column));
  if (uCaust.x > 0.0 && dist < 140.0) {
    // caustics need some column to focus in, and defocus with depth
    float focus = uCaust.x * exp(-column * 0.12) * clamp(1.0 - dist / 140.0, 0.0, 1.0) * smoothstep(0.04, 0.25, column);
    bed *= 1.0 + focus * (1.6 * causticWeb(wpos.xz + refr.xz * column * lateral) - 0.18);
  }
  vec3 body = mix(waterHue(turb, uBody.y) * uBody2.z, bed, trans);
  // what the surface reflects does not enter the water
  body *= 1.0 - fresnel * waterM;
  vec3 foamCol = vec3(0.50 + 0.42 * patLit);
  diffuseColor.rgb = mix(body, foamCol, foamMask);
  // ---- roughness: the slopes the footprint attenuation took out of the normals come back as GGX width (alpha^2 is
  // twice the one-dimensional slope variance, i.e. the two-dimensional one), so a distant sea glitters wide instead of
  // mirroring the sun
  float wRough = clamp(pow(uFoam.w + ns.lost, 0.25), 0.06, 1.0);
  wRough = mix(mix(0.32, wRough, waterM), 0.9, foamMask);
  // bubbles entrained under fresh breakers scatter the sun back out green, more so towards it
  float toSun = max(0.0, -dot(V, uSunDir));
  vec3 crestGlow = vec3(0.05, 0.45, 0.38) * uSunL * (0.02 * uBody.z * (0.55 + 0.45 * toSun * toSun))
    * max(smoothstep(0.55, 0.9, caps), bore) * (1.0 - foamMask);
  if (uDebug > 0.5) {
    diffuseColor.rgb = uDebug < 1.5 ? vec3(fract(depth), fract(depth * 0.1), depth < 0.0 ? 1.0 : 0.0)
      : uDebug < 2.5 ? vec3(coverF, foamMask, fract(phi)) : uDebug < 3.5 ? vec3(ns.lost * 10.0, wRough, waterM) : nW.xzy * 0.5 + 0.5;
    wRough = 1.0;
  }`;

export function patchOceanVertex(vs: string): string {
  return vs
    .replace('#include <common>', `#include <common>\n${VERT_PARS}`)
    .replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);')
    .replace('#include <begin_vertex>', VERT_BEGIN);
}

export function patchOceanFragment(fs: string): string {
  return fs
    .replace('#include <common>', `#include <common>\n${FRAG_PARS}`)
    .replace('#include <map_fragment>', FRAG_MAP)
    .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = wRough;')
    .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);')
    .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += crestGlow;')
    // water is a dielectric of index 1.333: 2% at normal incidence, not the 4% of the default
    .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>
      // (none with the Sea's Reflections hidden in the editor: uBody2.w)
      material.specularColor = vec3(0.02 * (1.0 - uBody2.w));
      material.specularColorBlended = vec3(0.02 * (1.0 - uBody2.w));
      material.specularF90 *= 1.0 - uBody2.w;`)
    .replace('#include <fog_fragment>', HAZE_FOG.replace(/vHazeW/g, 'wpos'));
}

/** one copy of the noise scrolled into the wave field (gpuocean shaders/wave_field.wgsl) */
export const FIELD_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }`;
export const FIELD_FRAG = /* glsl */ `
  uniform sampler2D uNoise[5];   // one noise variant per scrolled copy (different band orientations)
  uniform vec3 uCopies[5];       // uv offset, weight
  varying vec2 vUv;
  void main() {
    vec4 acc = uCopies[0].z * texture2D(uNoise[0], vUv + uCopies[0].xy);
    acc += uCopies[1].z * texture2D(uNoise[1], vUv + uCopies[1].xy);
    acc += uCopies[2].z * texture2D(uNoise[2], vUv + uCopies[2].xy);
    acc += uCopies[3].z * texture2D(uNoise[3], vUv + uCopies[3].xy);
    acc += uCopies[4].z * texture2D(uNoise[4], vUv + uCopies[4].xy);
    gl_FragColor = acc;
  }`;
