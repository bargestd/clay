// M0 materials, ported from the reference viewer: procedural window shader on metre-space facade UVs, flat-shaded
// vertex-coloured buildings, painted-ground terrain with fbm micro-variation. All GLSL lives in src/render/ so a WebGPU
// port (TSL) only touches this folder (docs/ARCHITECTURE.md §8.9).
import { SHOP_ROOM_GLSL, type ShopStockUniforms } from './shopStock';
import * as THREE from 'three';
import { SHOP_COLOURS } from '../core/shopColours';
import type { RoadUniforms } from './roadMaterial';
import { CITY_PROBE, SURFACE_GLSL, reliefTexture } from './surfaces';
import { CRACK_GLSL } from '../destruct/crackStrips';
import { FADE_GLSL, fadeUniform, setFadeReach } from './fade';
import { OPENINGS_GLSL, OPENINGS_VERT, OPENINGS_VERT_PARS } from './openingsGlsl';
import type { OpeningsUniforms } from './openings';
import { ANTI_TILE_GLSL } from './antiTile';
import { NOISE_CELLS } from './wearNoise';
import { CONC_GLSL } from '../surface/glsl';
import { THATCH_GLSL } from '../surface/thatch';
import { concUniforms } from '../surface/library';
import { rainPatch, rainWet } from './rainWet';

export const BAY = 3.0;      // facade bay width (m)
export const FLOOR = 3.2;    // storey height (m)

export interface SharedUniforms {
  uNight: { value: number };
  /** aerial haze on ground surfaces: e-folding distance (m); the ridges 25 km out still read through it */
  uHaze: { value: number };
  /** building streaming radius (m): buildings dither out over its last 14% instead of fogging into pale ghosts */
  uFadeR: { value: number };
  /** painted street-light illuminance (src/render/nightWindow.ts), lit surfaces multiply it: an array of two layers,
   *  the window around the camera (it wraps: read at world position over uNightSize) and the whole detail domain,
   *  coarse, where the window does not reach (one sampler: the terrain's fragment shader has no unit to spare) */
  uNightTex: { value: THREE.Texture | null };
  /** the detail domain: x0, y1, 1 / width, 1 / height (local metres) */
  uGroundRect: { value: THREE.Vector4 };
  /** where uNightTex is painted: x0, y0, x1, y1 (local metres; empty when x0 > x1) */
  uNightWin: { value: THREE.Vector4 };
  /** uNightTex's size (m) */
  uNightSize: { value: number };
  /** the grass (src/render/grassGlsl.ts): time (s) for its gusts, dryness of the season (0 the rains .. 1 harmattan), the
   *  grass blades' radius (m; 0 = none: src/render/grass.ts), the wind (1 as it was; the Grass settings') */
  uGrass: { value: THREE.Vector4 };
  /** how wet the city's surfaces are after rain, 0..1 (src/render/weather.ts; wetPatch) */
  uWet: { value: number };
}

/**
 * Rain on the city's surfaces (src/render/weather.ts): darker and glossier, most where they face up (a wet road, a
 * roof), a little on walls; added to a standard material's fragment shader just before its lighting. Nothing to see
 * and a branch skipped while shared.uWet is 0; no program changes with it.
 */
export function wetPatch(sh: { uniforms: Record<string, unknown>; fragmentShader: string }, shared: SharedUniforms): void {
  sh.uniforms.uWet = shared.uWet;
  // (Quality.rainWet: spots that join, a film, water in the hollows, in place of the one even gloss)
  if (rainWet() > 0) { rainPatch(sh); return; }
  // (a ground's shader may set the three globals per pixel, before its lighting: how much of the rain's gloss its surface
  // takes (earth soaks it up and goes dark, it is not a mirror unless water stands on it: groundLook), how much darker
  // it goes, and how much of the dielectric's specular it keeps (dry earth and dust have next to none at a grazing
  // view: Kobina, 3 Dec 2026, "the dirt grounds just look glossy"). At 1, as every other material has them)
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uWet;\nfloat accraWetGloss = 1.0, accraWetDark = 1.0, accraSpec = 1.0;')
    .replace('#include <lights_physical_fragment>', `if (uWet > 0.0) {
        float wUp = clamp(dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), 0.0, 1.0), w = uWet * mix(0.35, 1.0, wUp);
        diffuseColor.rgb *= 1.0 - 0.34 * w * accraWetDark;
        roughnessFactor = mix(roughnessFactor, 0.09, 0.85 * w * wUp * accraWetGloss);
      }
      #include <lights_physical_fragment>
      material.specularColor *= accraSpec; material.specularColorBlended *= accraSpec; material.specularF90 *= accraSpec;`);
}

/**
 * The split-sum lookup three.js reads for its standard material's specular (the dfgLUT texture) replaced by its analytic
 * fit (Karis, "Physically Based Shading on Mobile", 2014, as three itself had it before r17x): the same light to within
 * a few percent on rough surfaces, and one texture unit freed. For the terrain, whose fragment shader had 16 of 16 units
 * in use on High and Ultra (terrain.ts), so that it can read the ground look (src/render/groundLook.ts). Call after any
 * patch that expands lights_physical_pars_fragment itself (grassCanopyLight).
 */
export function analyticDfg(fs: string): string {
  const fn = /* glsl */ `
    vec2 accraDfg(float r, float nv) {
      const vec4 c0 = vec4(-1.0, -0.0275, -0.572, 0.022), c1 = vec4(1.0, 0.0425, 1.04, -0.04);
      vec4 q = r * c0 + c1;
      float a004 = min(q.x * q.x, exp2(-9.28 * nv)) * q.x + q.y;
      return vec2(-1.04, 1.04) * a004 + q.zw;
    }`;
  let s = fs.includes('#include <lights_physical_pars_fragment>') ? fs.replace('#include <lights_physical_pars_fragment>', THREE.ShaderChunk.lights_physical_pars_fragment) : fs;
  s = s.replace('#include <lights_fragment_begin>', THREE.ShaderChunk.lights_fragment_begin)
    .replace('texture2D( dfgLUT, vec2( material.roughness, dotNVms ) ).rg', 'accraDfg( material.roughness, dotNVms )')
    .replace('texture2D( dfgLUT, vec2( roughness, dotNV ) ).rg', 'accraDfg( roughness, dotNV )')
    .replace('uniform sampler2D dfgLUT;', `uniform sampler2D dfgLUT;${fn}`);
  if (s.includes('texture2D( dfgLUT')) console.warn('analyticDfg: three\'s DFG lookup changed; the terrain may run out of texture units');
  return s;
}

/** Replaces three's fog on ground-level surfaces: haze grows with distance, never quite hides distant terrain (under the plain sea, where it is a few
 * metres deep, it hides all: src/render/water/plainUnder.ts). */
export const HAZE_FOG = /* glsl */ `
  #ifdef USE_FOG
    {
      float hzd = length(vHazeW - cameraPosition);
      float hz = 1.0 - exp(-pow(hzd / uHaze, 1.3));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(hz, 0.0, uHaze < 100.0 ? 1.0 : 0.9));
    }
  #endif`;
export const HAZE_PARS = /* glsl */ `uniform float uHaze;`;
/** a material made for a page of its own (its fog three's, which is full at the streaming's edge: a jet 2.4 km off at night was a flat grey cut-out) brought into the city: it takes the city's haze */
export function hazed<M extends THREE.Material>(m: M, uHaze: { value: number }): M {
  const was = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey.call(m);
  m.onBeforeCompile = (s, r) => {
    was(s, r); s.uniforms.uHaze = uHaze;
    s.fragmentShader = s.fragmentShader.replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${HAZE_PARS}`).replace('#include <fog_fragment>', '#ifdef USE_FOG\n  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(1.0 - exp(-pow(vFogDepth / uHaze, 1.3)), 0.0, uHaze < 100.0 ? 1.0 : 0.9));\n#endif');
  };
  m.customProgramCacheKey = () => `hazed|${key}`; m.needsUpdate = true; return m;
}

/**
 * GLSL: street-light illuminance at a world position (three.js axes), 0 outside the detail domain: the window around
 * the camera where it is painted, fading over its outer eighth into the coarse layer over the whole domain. A pixel
 * reads only the layers it needs (explicit gradients, taken before the branches); the callers read it only at night.
 */
export const STREETLIGHT_GLSL = /* glsl */ `
  uniform highp sampler2DArray uNightTex;
  uniform vec4 uGroundRect;
  uniform vec4 uNightWin;
  uniform float uNightSize;
  uniform vec2 uLLFade;
  vec3 streetLight(vec3 wp) {
    vec2 g = vec2((wp.x - uGroundRect.x) * uGroundRect.z, (uGroundRect.y + wp.z) * uGroundRect.w);
    vec2 n = wp.xz / uNightSize;
    // (the gradients here, outside the branches, so a pixel reads only the layer it needs: inside the window, most)
    vec2 gx = dFdx(g), gy = dFdy(g), nx = dFdx(n), ny = dFdy(n);
    float e = min(min(wp.x - uNightWin.x, uNightWin.z - wp.x), min(-wp.z - uNightWin.y, uNightWin.w + wp.z));
    float k = clamp(e * 8.0 / uNightSize, 0.0, 1.0);
    vec3 l = vec3(0.0);
    if (k < 1.0) l = textureGrad(uNightTex, vec3(g, 1.0), gx, gy).rgb * (1.0 - k);
    if (k > 0.0) l += textureGrad(uNightTex, vec3(n, 0.0), nx, ny).rgb * k;
    // (within the local lights' radius the lamps light it themselves: the wash keeps a residue there, the sky's glow
    // and what the lamps' light does after its first bounce, and comes back to full as the lamps fade out of the
    // system's reach: src/render/lights). A pool that is no street's (the beach bars', nightPainter.ts) lies mostly out of
    // its lamps' reach and keeps four fifths: told by its colour, whiter than any road's light and warmer than a runway's
    if (uLLFade.x > 0.0) {
      float w = l.b / max(l.r, 1e-4);
      float own = smoothstep(0.15, 0.2, w) * (1.0 - smoothstep(0.62, 0.85, w));
      l *= mix(mix(uLLFade.y, max(uLLFade.y, 0.8), own), 1.0, smoothstep(0.8 * uLLFade.x, uLLFade.x, length(wp.xz - cameraPosition.xz)));
    }
    return (g.x < 0.0 || g.y < 0.0 || g.x > 1.0 || g.y > 1.0) ? vec3(0.0) : l;
  }
  // surfaces reflect the street lighting by their albedo, plus a faint haze so black asphalt is not a void
  // falls off faster than the painted glow (pools under the lamps), keeps its hue, a little whiter than sodium
  vec3 streetLit(vec3 albedo, vec3 light) {
    float l = dot(light, vec3(0.2126, 0.7152, 0.0722));
    return mix(vec3(l), light, 0.7) * l * (albedo * 1.9 + 0.006);
  }`;

/** the painted wash under the local lights (src/render/lights sets it a frame): their radius (m; 0 none, by day or with
 *  the system off) and what is left of the wash within it */
export const llFade = { value: new THREE.Vector2(0, 1) };

export function streetLightUniforms(shared: SharedUniforms): Record<string, { value: unknown }> {
  return { uNightTex: shared.uNightTex, uGroundRect: shared.uGroundRect, uNightWin: shared.uNightWin, uNightSize: shared.uNightSize, uLLFade: llFade };
}

const NOISE_GLSL = /* glsl */ `
  float vhash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(vhash(i), vhash(i + vec2(1,0)), u.x), mix(vhash(i + vec2(0,1)), vhash(i + vec2(1,1)), u.x), u.y); }
  float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int k = 0; k < 4; k++){ s += a * vnoise(p); p *= 2.07; a *= 0.5; } return s; }`;


/** The roofs' own surfaces (Quality.roofKit; Kobina, 10 Dec 2026; research and the live prototype this is ported from:
 *  docs/research/houses/page/roofs.js). Each kind is a height h(u, v) in metres under the roof's plane, worked out from
 *  the profile's real dimensions (u metres along the eave, v metres up the slope): no texture. The normal comes from h,
 *  the parallax marches h (the plane is the relief's top, so nothing stands proud of the mesh), the self-shadow marches
 *  it toward the sun. Each band of h fades out as a pixel grows past a third of its period, and the slope it took goes
 *  into the roughness, so a sheet seen from the air reads as a sheet and never shimmers. Kinds (src/gen/typology.ts RK):
 *  1 corrugated zinc, 2 long-span (IBR), 3 step tile, 4 standing seam, 5 stone-coated, 6 clay, 7 shingle, 8 asbestos. */
const ROOF_GLSL = /* glsl */ `
  #if ROOF_KIT > 0
  uniform vec4 uRoofKit;        // x the parallax's range (m), y the self-shadow's (m), z 1: today's roofs (for A/Bs), w 1: the uv shown
  float rkSun = 1.0;            // the self-shadow on the sun (lights_fragment_begin)
  float rkKeep(float P, float px) { return 1.0 - smoothstep(0.3 * P, 0.65 * P, px); }
  float rkBump(float x, float a, float b) { return 1.0 - smoothstep(a, b, abs(x)); }
  // the profile's depth (m): the top of every kind's h
  float rkHmax(float k) { return k < 1.5 ? 0.0192 : k < 2.5 ? 0.039 : k < 3.5 ? 0.046 : k < 4.5 ? 0.032 : k < 5.5 ? 0.045 : k < 6.5 ? 0.056 : k < 7.5 ? 0.014 : 0.048; }
  // h(p) above the profile's bottom (m); px metres a pixel, sd the building's seed. Maths only (one hash for zinc's laps
  // and clay's courses): it is read up to 25 times a pixel within the parallax's range
  // fbm without the octaves smaller than about two pixels (fpx: a pixel in p's units), each faded out as it shrinks, so
  // from the air the wear costs one octave, not four, and never pops; normalised to fbm's own range
  float rkFbm(vec2 p, float fpx) {
    float s = 0.0, w = 0.0, a = 0.5;
    for (int k = 0; k < 4; k++) {
      float o = a * (1.0 - smoothstep(0.25, 0.5, fpx));
      if (o <= 0.0) break;
      s += o * vnoise(p); w += o;
      p *= 2.07; fpx *= 2.07; a *= 0.5;
    }
    return w > 0.0 ? s / w * 0.9375 : 0.47;
  }
  // a part narrower than a pixel is widened to one rather than dropped, so a seam or a course stays a line from the air;
  // the edge of a part from a to b metres off its middle, b at least a pixel past a
  float rkEdge(float d, float a, float b, float px) { return 1.0 - smoothstep(a, max(b, a + px), d); }
  float rkH(float k, vec2 p, float px, float sd) {
    // (past a third of a metre a pixel every band has faded: each kind's flat level, for nothing)
    if (px > 0.3) return k < 2.5 ? 0.009 : k < 3.5 ? 0.012 : k < 4.5 ? 0.003 : k < 5.5 ? 0.014 : k < 6.5 ? 0.027 : k < 7.5 ? 0.006 : 0.024;
    if (k < 1.5) {                                   // corrugated: 76 mm waves 18 mm deep, sheets 0.76 m by 2.44 m lapped
      float kp = rkKeep(0.076, px);
      float lapD = fract(p.y / 2.44 + hash12(vec2(floor(p.x / 0.76), sd)) * 0.2) * 2.44;
      float lap = (1.0 - rkEdge(lapD, 0.0, 0.004, px)) * 0.0012;
      return 0.009 * (1.0 + cos(82.673 * p.x)) * kp + 0.009 * (1.0 - kp) + lap;
    } else if (k < 2.5) {                            // long-span IBR: trapezoid ribs every 178 mm, 37 mm tall, two minor ribs
      float x = fract(p.x / 0.178) * 0.178 - 0.089, ax = abs(x);
      float rib = 0.037 * rkEdge(ax, 0.011, 0.028, px * 0.8);
      float minor = 0.003 * (rkBump(ax - 0.05, 0.0, 0.007) + rkBump(ax - 0.07, 0.0, 0.007));
      float kr = rkKeep(0.178, px);
      return rib * kr + minor * rkKeep(0.014, px) + 0.009 * (1.0 - kr);
    } else if (k < 3.5) {                            // step tile: rounded ribs 203 mm across, a 28 mm step every 300 mm
      float x = fract(p.x / 0.203);
      float wave = 0.006 * (1.0 - cos(6.2832 * x)) + 0.006 * (1.0 - smoothstep(0.0, 0.18, x) * smoothstep(1.0, 0.82, x));
      float y = fract(p.y / 0.30) * 0.30;
      float st = 0.028 * (1.0 - smoothstep(0.0, 0.255, y)) * (1.0 - rkEdge(y, 0.0, 0.009, px));
      float ks = rkKeep(0.30, px);
      return wave * rkKeep(0.203, px) + st * ks + 0.012 * (1.0 - ks);
    } else if (k < 4.5) {                            // standing seam: pans 420 mm, seams 30 mm tall, the pans' stiffening lines
      float sx = fract(p.x / 0.42) * 0.42, sdist = min(sx, 0.42 - sx), x = sx - 0.21;
      float w0 = max(0.005, px * 0.5);
      float seam = 0.030 * rkEdge(sdist, w0, 0.011, px) * (0.92 + 0.08 * sqrt(max(0.0, 1.0 - sdist / max(0.008, px))));
      float stria = 0.0012 * (0.5 + 0.5 * cos(125.66 * x)) * rkBump(x, 0.11, 0.13);
      float ks = rkKeep(0.42, px);
      return seam * ks + stria * rkKeep(0.05, px) + 0.003 * (1.0 - ks);
    } else if (k < 5.5) {                            // stone-coated (Milano): waves 215 mm, courses 370 mm
      float x = fract(p.x / 0.215), y = fract(p.y / 0.37) * 0.37;
      float wave = 0.016 * (0.5 - 0.5 * cos(6.2832 * x));
      float st = 0.028 * (1.0 - smoothstep(0.0, 0.34, y)) * (1.0 - rkEdge(y, 0.0, 0.0074, px));
      float ks = rkKeep(0.37, px);
      return wave * rkKeep(0.215, px) + st * ks + 0.014 * (1.0 - ks);
    } else if (k < 6.5) {                            // clay Roman tile: pan and roll 200 mm, courses 330 mm, each tile a little off
      float x = fract(p.x / 0.2), y = fract(p.y / 0.33) * 0.33;
      float j = hash12(vec2(floor(p.x / 0.2), floor(p.y / 0.33)) + sd) - 0.5;
      float roll = 0.040 * pow(max(0.0, sin(3.1416 * clamp((x - 0.62) / 0.38, 0.0, 1.0))), 0.6);
      float pan = 0.005 * (1.0 - cos(6.2832 * clamp(x / 0.62, 0.0, 1.0)));
      float lift = (0.014 * (1.0 - y / 0.33) + 0.003 * j) * (1.0 - rkEdge(y, 0.0, 0.01, px));
      float kt = rkKeep(0.2, px), kc = rkKeep(0.33, px);
      return (roll + pan) * kt + 0.02 * (1.0 - kt) + lift * kc + 0.007 * (1.0 - kc);
    } else if (k < 7.5) {                            // laminated shingle: courses 143 mm, tabs of 100 to 330 mm
      float row = floor(p.y / 0.143), y = fract(p.y / 0.143) * 0.143;
      float tx = p.x / 0.25 + hash12(vec2(row, sd)) * 3.0;
      float lam = step(0.45, hash12(vec2(floor(tx), row) + sd));
      float th = 0.004 + 0.004 * lam * step(0.05, y);
      float edge = 0.006 * (1.0 - y / 0.143) * (1.0 - rkEdge(y, 0.0, 0.006, px));
      float kt = rkKeep(0.143, px);
      return (th + edge) * kt + 0.006 * (1.0 - kt);
    }
    float kp = rkKeep(0.146, px);                     // asbestos-cement "big six": 146 mm waves 48 mm deep
    return 0.024 * (1.0 + cos(43.035 * p.x)) * kp + 0.024 * (1.0 - kp);
  }
  // the slope a kind's bands lose as they fade: into the roughness, so the highlight spreads as the ribs would spread it
  float rkLost(float k, float px) {
    if (k < 1.5) return 0.7 * (1.0 - rkKeep(0.076, px));
    if (k < 2.5) return 0.55 * (1.0 - rkKeep(0.178, px));
    if (k < 3.5) return 0.45 * (1.0 - rkKeep(0.3, px));
    if (k < 4.5) return 0.25 * (1.0 - rkKeep(0.42, px));
    if (k > 7.5) return 0.6 * (1.0 - rkKeep(0.146, px));
    return 0.4 * (1.0 - rkKeep(0.33, px));
  }
  #endif
`;

/** `signColour(i)`: the shop palette shared with the sign board props (src/core/shopColours.ts), converted to linear */
const SIGN_GLSL = (() => {
  const c = new THREE.Color();
  const f = (x: number) => x.toFixed(4);
  const rgb = (hex: number) => { c.setHex(hex); return `vec3(${f(c.r)}, ${f(c.g)}, ${f(c.b)})`; };
  const rows = SHOP_COLOURS.map((hex, k) => `if (i < ${k}.5) return ${rgb(hex)};`);
  return `vec3 signColour(float i) { ${rows.join(' ')} return ${rgb(SHOP_COLOURS[SHOP_COLOURS.length - 1])}; }`;
})();

/** M5 facades (docs/PLAN.md M5): procedural trim on each wall segment. uv = (metres along the segment, metres above the
 *  ground datum); `wl` = aWall [segment length in 0.25 m, edge class (0 side, 1 front, 2 party), segment hash, 0];
 *  `sty` = aStyle [surface class, type, floors, seed]. Fine detail fades out with the footprint of a pixel. */
const FACADE_GLSL = /* glsl */ `
  float bhash(float a, float b) { return hash12(vec2(a, b)); }
  bool isT(float t, float a) { return abs(t - a) < 0.5; }
  ${SIGN_GLSL}
  vec3 doorColour(float h) {
    vec3 c = vec3(0.13, 0.075, 0.05);
    if (h > 0.25) c = vec3(0.12, 0.20, 0.30);
    if (h > 0.5) c = vec3(0.30, 0.07, 0.07);
    if (h > 0.75) c = vec3(0.07, 0.07, 0.08);
    return c;
  }
  // the glass's share of this pixel and what lies behind it, for the glass and relief below (Quality.facadeGlass): the
  // point on the glass in its room (m from the room's left wall and its floor), the room (width, height, depth, seed),
  // the opening in it (left, right, sill, head), its kind (x 1 offices, y louvres, z the building's seed) and lamp
  float fGlass = 0.0, fLit = 0.0, fRefl = 0.0;
  // (the building's own door or window's share of this pixel, Quality.openings: the wall's finishes, relief and
  // weathering stay off it; 0 without the openings)
  float fOpen = 0.0;
  // (its walls are concrete with a look of their own, CONC: the render's finishes, dust and mottle stay off them)
  float fConc = 0.0;
  vec2 fRoomP = vec2(0.0);
  vec4 fRoom = vec4(1.0), fWin = vec4(0.0), fKind = vec4(0.0);
  #if FACADE_GLASS > 1
  /** what is seen through a pane: a ray from the glass into the room behind it (p, room, win, kind as fRoomP...; d the
   *  view ray with x along the wall, y up and z out of it). Homes have curtains a hand behind the glass (two panels
   *  drawn from the sides, some closed, some a sheer net across), pastel walls, a tiled floor, a wardrobe or cabinet,
   *  a tube or a bulb in the ceiling; offices ceiling panels, desks and partitions. Radiance, linear */
  vec3 m5Room(vec2 p, vec3 d, vec4 room, vec4 win, vec4 kind, float night, float lit) {
    d.z = min(d.z, -1e-3);
    float sd = room.w * 97.0;
    vec3 lampC = mix(vec3(1.0, 0.8, 0.58), vec3(0.86, 0.93, 1.0), step(0.45, bhash(sd, 9.2)));
    float on = night > 0.5 ? lit : lit * step(0.75, bhash(sd, 41.0));
    float day = 1.0 - night;
    float tx = d.x > 0.0 ? (room.x - p.x) / d.x : -p.x / min(d.x, -1e-4);
    float ty = d.y > 0.0 ? (room.y - p.y) / d.y : -p.y / min(d.y, -1e-4);
    float tz = -room.z / d.z;
    float t = min(tx, min(ty, tz));
    vec3 h = vec3(p, 0.0) + d * t;
    vec3 wallC = kind.x > 0.5 ? vec3(0.66, 0.65, 0.62)
      : bhash(sd, 1.3) < 0.25 ? vec3(0.78, 0.74, 0.62) : bhash(sd, 1.3) < 0.5 ? vec3(0.62, 0.72, 0.66)
      : bhash(sd, 1.3) < 0.75 ? vec3(0.64, 0.7, 0.8) : vec3(0.8, 0.66, 0.56);
    vec3 c, em = vec3(0.0);
    if (t == ty && d.y > 0.0) {
      c = vec3(0.72);
      if (kind.x > 0.5) {
        vec2 g = fract(h.xz / 1.2);
        em = step(0.3, g.x) * step(g.x, 0.7) * step(0.15, g.y) * step(g.y, 0.85) * lampC * on * (night > 0.5 ? 3.0 : 0.55);
      } else {
        vec2 q = vec2(h.x - room.x * 0.5, h.z + room.z * 0.45);
        em = step(abs(q.x), 0.6) * step(abs(q.y), 0.035) * lampC * on * (night > 0.5 ? 6.0 : 2.4);
      }
    } else if (t == ty) {
      vec2 g = fract(h.xz / 0.4);
      c = kind.x > 0.5 ? vec3(0.16, 0.16, 0.17)
        : mix(vec3(0.42, 0.38, 0.33), vec3(0.62, 0.6, 0.56), bhash(sd, 5.5)) * (0.88 + 0.12 * step(0.03, min(g.x, g.y)));
    } else if (t == tz) {
      c = wallC;
      if (kind.x > 0.5) {
        float dx = fract(h.x / 2.4 + bhash(sd, 2.0));
        c = mix(c, vec3(0.12, 0.11, 0.1), step(h.y, 1.1) * step(0.12, dx) * step(dx, 0.85) * 0.85);
      } else {
        float fx = bhash(sd, 31.0) * max(room.x - 1.4, 0.0);
        float wd = step(fx, h.x) * step(h.x, fx + mix(0.8, 1.5, bhash(sd, 33.0))) * step(h.y, mix(0.9, 2.0, bhash(sd, 35.0)));
        c = mix(c, mix(vec3(0.16, 0.09, 0.05), vec3(0.32, 0.22, 0.13), bhash(sd, 37.0)), wd);
        float px0 = fract(bhash(sd, 39.0) + 0.5) * max(room.x - 0.8, 0.0);
        float pic = step(px0, h.x) * step(h.x, px0 + 0.5) * step(1.5, h.y) * step(h.y, 1.9) * (1.0 - wd);
        c = mix(c, vec3(0.2, 0.16, 0.12), pic * 0.8);
      }
    } else {
      c = wallC * 0.85;
      c = mix(c, vec3(0.22, 0.15, 0.1), step(h.y, 2.1) * step(abs(-h.z - room.z * 0.65), 0.45));
    }
    float fall = exp(h.z * 0.2);
    // (at night a lit room is as bright as the old lit panes: about 1.6 over its walls)
    vec3 rad = c * (vec3(0.1) * day * (0.45 + 0.55 * fall) + lampC * on * (night > 0.5 ? 1.9 * (0.6 + 0.4 * fall) : 0.05)) + em;
    if (kind.x < 0.5) {
      // curtains 9 cm behind the glass
      float tc = -0.09 / d.z;
      vec2 cp = p + d.xy * tc;
      float cs = bhash(sd, 21.0), ww = win.y - win.x;
      float drawn = cs < 0.22 ? 0.0 : cs < 0.82 ? mix(0.16, 0.4, (cs - 0.22) / 0.6) : 0.52;
      float inY = step(win.z - 0.15, cp.y) * step(cp.y, win.w + 0.25);
      float cover = max(step(cp.x, win.x + drawn * ww) * step(win.x - 0.3, cp.x), step(win.y - drawn * ww, cp.x) * step(cp.x, win.y + 0.3)) * inY * step(0.01, drawn);
      float fh = bhash(sd, 23.0);
      vec3 fab = fh < 0.18 ? vec3(0.42, 0.06, 0.06) : fh < 0.34 ? vec3(0.62, 0.48, 0.16) : fh < 0.5 ? vec3(0.1, 0.16, 0.42)
        : fh < 0.66 ? vec3(0.78, 0.72, 0.6) : fh < 0.8 ? vec3(0.14, 0.32, 0.18) : vec3(0.36, 0.14, 0.34);
      fab *= 0.72 + 0.28 * cos(cp.x * 52.0 + sd * 3.0);
      vec3 cAmb = vec3(0.16) * day + lampC * on * (night > 0.5 ? 1.3 : 0.03);     // (at night lit from behind, through the cloth)
      float sheer = step(0.62, bhash(sd, 29.0)) * inY * 0.55;
      rad = mix(rad, vec3(0.8) * cAmb, sheer * (1.0 - cover));
      rad = mix(rad, fab * cAmb, cover);
    }
    return rad;
  }
  #endif
  #if OPENINGS > 0
  ${OPENINGS_GLSL}
  #endif
  void facade(inout vec3 alb, inout float rough, inout vec3 emis, vec2 uv, float px, float cls, float typ, float nowin, vec4 sty, vec4 wl, float night) {
    // a crack's strip over a wall (src/destruct/crackStrips.ts, src/gen/walls.ts vertCrack): its finish + 8, the crack's
    // half width (0.02 mm steps) and which side of the strip (0, 255) in place of the height and edge bytes
    float crkW = 0.0, crkA = 0.0;
    if (wl.w > 7.5) { crkW = wl.x * 0.00002; crkA = (wl.y / 255.0 * 2.0 - 1.0) * (2.6 * crkW + 0.002); wl = vec4(0.0, 0.0, wl.z, wl.w - 8.0); }
    float L = wl.x * 0.25, ec = wl.y, hs = wl.z / 255.0, sd = sty.w / 255.0, nfl = max(sty.z, 1.0);
    float u = uv.x, v = uv.y;
    if (wl.w > 6.5 && wl.w < 7.5) {
      // precast concrete (a welded mesh fence's coping): cast smooth, a little mottled, grimier where the rain runs off
      float n = vnoise(uv * vec2(9.0, 13.0) + hs * 7.0), m = vnoise(uv * vec2(0.9, 1.7) + sd * 5.0);
      alb *= (0.95 + 0.07 * n) * (0.9 + 0.12 * m);
      rough = 0.82;
      return;
    }
    if (wl.w > 5.5 && wl.w < 6.5) {
      // brick (a welded mesh fence's low wall: src/gen/wallStyles.ts WELDED; Kobina's picture, 10 Dec 2026): stretcher
      // bond, 215 x 65 mm bricks in 10 mm joints, each brick its own shade of fired clay, the joints a grey mortar; the
      // joints box-filtered over the pixel, and where they are smaller than it the wall's mean of brick and mortar
      float bw = 0.225, bh = 0.075, row = floor(v / bh);
      vec2 bc = vec2(u / bw + 0.5 * mod(row, 2.0), v / bh), cell = floor(bc), f = fract(bc);
      float ed = min(min(f.x, 1.0 - f.x) * bw, min(f.y, 1.0 - f.y) * bh);
      float aa = px * 0.7, joint = 1.0 - smoothstep(0.005 - aa, 0.005 + aa, ed);
      float h1 = bhash(cell.x + hs * 91.0, cell.y + sd * 7.0), h2 = bhash(cell.y + 17.0, cell.x + hs * 13.0);
      vec3 brick = alb * (0.74 + 0.42 * h1) * mix(vec3(1.0), vec3(0.86, 0.94, 1.08), h2 * h2) * (0.9 + 0.16 * vnoise(uv * vec2(31.0, 47.0) + hs * 5.0));
      vec3 mortar = vec3(0.3, 0.29, 0.27) * (0.85 + 0.25 * vnoise(uv * 19.0 + sd * 3.0));
      float far = smoothstep(0.006, 0.03, px);
      alb = mix(mix(brick, mortar, joint), mix(alb * 0.97, mortar, 0.13), far);
      // (dust kicked up its foot)
      alb = mix(alb, alb * vec3(1.06, 0.8, 0.62), (1.0 - smoothstep(0.0, 0.35, v)) * 0.35);
      rough = 0.9;
      return;
    }
    if (wl.w > 4.5 && wl.w < 5.5) {
      // painted steel (a metal barrier: src/gen/wallStyles.ts BARRIER): its paint weathered, rust bleeding through in
      // patches and streaks down from the rails; no dado, dust or render
      float pn = vnoise(uv * vec2(1.7, 3.1) + hs * 23.0), st = vnoise(vec2(uv.x * 9.0 + hs * 5.0, uv.y * 0.8));
      float rust = smoothstep(0.55, 0.8, pn * 0.75 + st * 0.35);
      alb = mix(alb, alb * vec3(0.78, 0.6, 0.42), rust) * (0.9 + 0.16 * vnoise(uv * vec2(5.0, 11.0) + sd * 7.0));
      rough = 0.62 + 0.25 * rust;
      return;
    }
    if (wl.w > 3.5 && wl.w < 4.5) {
      // galvanised steel (a steel guard rail: src/gen/wallStyles.ts GUARD): the zinc's spangle and duller patches where
      // it has weathered; no dado, dust or render (its metalness is set after this)
      float sp = vnoise(uv * vec2(7.0, 19.0) + hs * 17.0), wz = vnoise(uv * vec2(0.45, 1.3) + sd * 13.0);
      alb *= (0.92 + 0.12 * sp) * (0.88 + 0.18 * wz);
      rough = 0.5 + 0.14 * sp + 0.12 * wz;
      return;
    }
    float lod = smoothstep(0.06, 0.45, px);
    float aa = px * 1.2;
    float lum0 = dot(alb, vec3(0.2126, 0.7152, 0.0722));
    bool tower = isT(typ, 16.0) || (cls > 1.5 && cls < 2.5);
    bool arch = isT(typ, 11.0) || isT(typ, 12.0);
    bool inst = isT(typ, 13.0) || isT(typ, 14.0) || isT(typ, 15.0) || isT(typ, 17.0) || isT(typ, 18.0) || isT(typ, 19.0) || isT(typ, 24.0) || isT(typ, 25.0);
    bool shop = isT(typ, 5.0) || isT(typ, 20.0);
    bool unf = isT(typ, 6.0);

    // ---- bays along this wall segment
    float margin = tower ? 0.0 : mix(0.55, 1.0, hs);
    float usable = max(L - 2.0 * margin, 0.0);
    float bw0 = tower ? 1.5 : inst ? mix(2.7, 3.6, sd) : arch ? mix(3.4, 4.6, sd) : mix(2.6, 3.9, sd);
    float nb = max(1.0, floor(usable / bw0 + 0.5));
    float bw = usable / nb;
    float x = u - margin;
    float bi = floor(x / bw), xb = x - bi * bw;
    float ww = tower ? bw : inst ? bw - mix(0.5, 0.9, sd) : arch ? 1.05 : clamp(bw * mix(0.34, 0.48, sd), 0.8, 1.55);
    float wh = tower ? 2.35 : inst ? 1.3 : arch ? 2.5 : mix(1.1, 1.45, sd);
    float sill = tower ? 0.8 : inst ? 0.95 : arch ? 1.1 : mix(0.9, 1.05, sd);
    float fh = tower ? 3.6 : inst ? 3.5 : shop ? 3.4 : arch ? 6.5 : 3.0;
    float fi = floor(max(v, 0.0) / fh), yf = max(v, 0.0) - fi * fh;
    float maxFi = nfl - 1.0;
    bool open = nowin < 0.5 && L > 2.0 && ec < 1.5 && x >= 0.0 && x < usable && fi <= maxFi;
    float bAll = bhash(bi + floor(hs * 97.0), fi + sd * 31.0);
    // (the building's own doors and windows, Quality.openings: src/gen/openings.ts, openingsGlsl.ts)
    bool opOn = false, isBalc = false;
    #if OPENINGS > 0
    opOn = open && !tower && opLoad();
    #endif

    // ---- openings: window / door / shopfront
    float dx = abs(xb - 0.5 * bw) - 0.5 * ww;
    float dy = max(sill - yf, yf - (sill + wh));
    float dwin = max(dx, dy);
    if (arch) {
      float cyc = sill + wh - ww * 0.5;
      if (yf > cyc) dwin = length(vec2(abs(xb - 0.5 * bw), yf - cyc)) - ww * 0.5;
    }
    float frontWall = step(0.5, ec) * step(ec, 1.5);
    float doorBay = floor(fract(sd * 7.31 + hs) * nb);
    bool isDoor = open && fi < 0.5 && frontWall > 0.5 && abs(bi - doorBay) < 0.5 && !tower && !shop;
    #if OPENINGS > 0
    if (opOn && opD.x > 0.5) isDoor = open && fi < 0.5 && abs(opEdge - opD.z) < 0.5 && abs(bi - opD.w) < 0.5 && !shop;
    if (opOn && opBalcN > 0.5 && !isDoor) isBalc = opBalcony(bi, fi);
    #endif
    bool isShop = open && fi < 0.5 && frontWall > 0.5 && shop;
    float win = 0.0, frame = 0.0, glassK = 0.0;
    vec3 glass = vec3(0.0);
    #if OPENINGS > 0
    if (isDoor && opD.x > 0.5) {
      // the building's own door, set back in its reveal close up (OPENINGS 2: opPar)
      float dep = 0.1 * opPar.z;
      vec2 sh = opPar.xy * dep;
      vec3 wallC = alb;
      opDoor(alb, rough, glassK, win, xb - 0.5 * bw + sh.x, yf + sh.y, aa, lod, hs);
      // (the reveal: where the ray meets the jamb before the door, the wall's own render in shade)
      if (dep > 0.0) {
        float wun = 0.0, gk = 0.0; vec3 a2 = wallC; float r2 = rough;
        opDoor(a2, r2, gk, wun, xb - 0.5 * bw, yf, aa, lod, hs);
        float rev = clamp(wun - win, 0.0, 1.0);
        alb = mix(alb, wallC * 0.55, rev);
        win = max(win, wun);
      }
      fOpen = win;
      #if FACADE_GLASS > 0
      fGlass = glassK;
      fRoomP = vec2(xb + sh.x, yf + sh.y);
      fRoom = vec4(bw, fh - 0.18, 4.0, bhash(bi + floor(hs * 97.0), sd * 53.0));
      fWin = vec4(0.5 * bw - 0.9, 0.5 * bw + 0.9, 0.0, 2.6);
      fKind = vec4(0.0, 0.0, sd, opW.y + 1.0);
      #endif
    } else
    #endif
    if (isDoor) {
      float ddx = abs(xb - 0.5 * bw) - 0.5 * mix(0.95, 1.15, sd);
      float ddy = max(-yf, yf - 2.1);
      float d = max(ddx, ddy);
      win = (1.0 - smoothstep(-aa, aa, d));
      frame = win * (1.0 - smoothstep(0.05 - aa, 0.05 + aa, -d));
      alb = mix(alb, doorColour(bhash(sd, 3.0)), win * (1.0 - frame * 0.4));
      rough = mix(rough, 0.5, win);
      // step and lintel
      alb *= 1.0 - 0.18 * (1.0 - smoothstep(0.0, 0.12, d)) * step(0.0, d) * (1.0 - lod);
    } else if (isShop) {
      float sx = abs(xb - 0.5 * bw) - 0.5 * (bw - 0.55);
      float sy = max(0.04 - yf, yf - 2.45);
      float d = max(sx, sy);
      win = (1.0 - smoothstep(-aa, aa, d));
      // (shut by its wall's hash; within uShopR of the camera a gate model stands in it and the inside shows behind)
      float closed = step(0.45, bhash(floor(hs * 50.0), 7.0)) * step(uShopR, length(vHazeW - cameraPosition));
      vec3 shutter = vec3(0.42, 0.43, 0.44) * (0.92 + 0.10 * sin(yf * 90.0) * (1.0 - lod));
      vec3 inside = vec3(0.045, 0.04, 0.04) + 0.05 * smoothstep(1.0, 2.2, yf);
      alb = mix(alb, mix(inside, shutter, closed), win);
      rough = mix(rough, mix(0.2, 0.45, closed), win);
      #if SHOP_ROOM > 0
      // (what it sells is drawn with the lights: below, after the glass)
      fShop = win * (1.0 - closed); fShopP = vec2(xb, yf);
      fShopB = vec4(bw, bi, step(0.33, bhash(bi + floor(hs * 97.0), 9.0)), 0.0);
      #else
      // the shop's lights at night, where its inside shows (an open shop's, and behind the gate models' holes and glass)
      // (dim and uneven, brightest under the ceiling; a third of them dark)
      float lit = step(0.33, bhash(bi + floor(hs * 97.0), 9.0)) * (0.5 + 0.5 * bhash(bi, floor(hs * 31.0)));
      emis += night * vec3(1.0, 0.72, 0.42) * 0.05 * lit * win * (1.0 - closed) * (0.35 + 0.65 * smoothstep(0.3, 2.3, yf));
      #endif
      // sign band above the opening
      float sg = (1.0 - smoothstep(-aa, aa, max(abs(xb - 0.5 * bw) - 0.5 * bw + 0.1, max(2.55 - yf, yf - 3.15))));
      vec3 sc = signColour(mod(floor(wl.z + 0.5) * 5.0 + bi * 3.0 + floor(sty.w + 0.5), ${SHOP_COLOURS.length}.0));   // = shopColourIndex() in shopColours.ts
      // lettering: a few dark blocks along the board, only where a pixel is smaller than a letter
      float word = step(0.42, bhash(floor(xb / 0.32) + bi * 13.0, floor(hs * 20.0))) * step(abs(yf - 2.85), 0.17) * step(0.35, xb) * step(xb, bw - 0.35);
      alb = mix(alb, sc * (1.0 - 0.55 * word * (1.0 - lod)), sg);
      glassK = 0.0;
    }
    #if OPENINGS > 0
    else if (open && opOn && (isBalc || opW.x > 0.5)) {
      // the building's own windows by kind (a balcony's door: a glazed slider to near the floor), the glass set back in
      // its reveal close up (OPENINGS 2), the bars on the wall's face
      float wk = isBalc ? 1.0 : opW.x;
      float ow = isBalc ? clamp(bw * 0.62, 1.5, 2.4) : ww;
      float osl = isBalc ? 0.04 : sill, oh = isBalc ? min(fh - 0.55, 2.2) : wh;
      float ox = xb - 0.5 * bw;
      float dO = max(abs(ox) - 0.5 * ow, max(osl - yf, yf - osl - oh));
      win = 1.0 - smoothstep(-aa, aa, dO);
      vec2 sh = opPar.xy * (0.12 * opPar.z);
      vec2 p0 = vec2(ox + 0.5 * ow, yf - osl) + sh;
      vec3 wallC = alb, tc; float f0;
      opTint(opW.y, tc, f0);
      float t = clamp(p0.y / oh, 0.0, 1.0);
      vec3 a2 = mix(vec3(0.04, 0.055, 0.07), vec3(0.17, 0.23, 0.29), t * t) * (0.75 + 0.5 * bAll) * mix(vec3(1.0), tc, 0.6);
      if (opW.y > 5.5) a2 = vec3(0.33, 0.35, 0.36) * (0.9 + 0.2 * t);         // (obscure glass: a pale frosted grey)
      float r2 = 0.12, gk = 0.0, fr = 0.0, lv = 0.0;
      opWindow(a2, r2, gk, fr, lv, wk, p0, ow, oh, aa, lod, hs, bi);
      // (the reveal: where the ray behind the face meets the jamb, not the window: the wall's render in shade)
      float rev = win * smoothstep(-aa, aa, max(abs(p0.x - 0.5 * ow) - 0.5 * ow, max(-p0.y, p0.y - oh)));
      alb = mix(alb, a2, win);
      alb = mix(alb, wallC * mix(0.55, 0.75, step(p0.y, 0.0)), rev);
      rough = mix(rough, r2, win * (1.0 - rev));
      frame = fr * win;
      glassK = gk * win * (1.0 - rev);
      fOpen = win * (1.0 - rev);
      // bars over it, on the floors the record says (1 the ground floor, 2 all)
      float bars = 0.0;
      if (!isBalc && opW.w > 0.5 && (opBarsF > 1.5 || fi < 0.5)) {
        vec2 pb = vec2(ox + 0.5 * ow, yf - osl);
        bars = opBars(pb, ow, oh, opW.w, aa) * (1.0 - smoothstep(0.3, 0.6, lod));
        alb = mix(alb, opBarCol(pb, hs), bars);
        rough = mix(rough, 0.55, bars);
        glassK *= 1.0 - bars;
      }
      if (!isBalc) {
        float sk = mod(opW.z, 16.0), hk = floor(opW.z / 16.0);
        if (sk > 0.5) opSill(alb, rough, sk, ox, yf - osl, ow, aa, lod);
        if (hk > 0.5) opHood(alb, hk, ox, yf - osl - oh, yf - osl, ow, aa, lod);
        // rain streaks below it (where there is no sill to throw the water clear, more)
        float below = clamp((osl - yf) / 1.4, 0.0, 1.0);
        float inX = 1.0 - smoothstep(0.5 * ow, 0.5 * ow + 0.25, abs(ox));
        float st = vnoise(vec2(u * 15.0 + hs * 20.0, 0.0));
        alb *= 1.0 - (sk > 0.5 ? 0.12 : 0.22) * (1.0 - below) * step(0.0, osl - yf) * inX * (0.4 + 0.6 * st) * (1.0 - win);
      }
      // the reveal's shadow just outside the opening, flat (OPENINGS 1) or by the depth (2: in the reveal above)
      float rv = (1.0 - smoothstep(0.0, 0.09, max(dO, 0.0))) * step(0.001, dO) * (1.0 - lod) * (1.0 - opPar.z);
      alb *= 1.0 - 0.28 * rv * (yf > osl + 0.5 * oh ? 1.0 : 0.45);
      #if FACADE_GLASS > 0
      fGlass = glassK;
      fRoomP = vec2(xb + sh.x, yf + sh.y);
      fRoom = vec4(bw, fh - 0.18, mix(3.2, 5.5, bhash(bi + 7.0, fi + sd * 17.0)), bhash(bi + floor(hs * 97.0), fi + sd * 53.0));
      fWin = vec4(0.5 * bw - 0.5 * ow, 0.5 * bw + 0.5 * ow, osl, osl + oh);
      fKind = vec4(0.0, lv, sd, opW.y + 1.0);
      #endif
    }
    #endif
    else if (open) {
      float dd = dwin;
      win = 1.0 - smoothstep(-aa, aa, dd);
      frame = win * (1.0 - smoothstep(0.045 - aa, 0.045 + aa, -dd));
      float gl = win * (1.0 - frame);
      float t = clamp((yf - sill) / wh, 0.0, 1.0);
      glass = mix(vec3(0.04, 0.055, 0.07), vec3(0.17, 0.23, 0.29), t * t) * (0.75 + 0.5 * bAll);
      // louvres on institutional / some house windows
      float louvre = (inst || bAll > 0.55) ? step(0.4, fract((yf - sill) / 0.085)) * (1.0 - lod) : 0.0;
      glass *= 1.0 - 0.45 * louvre;
      // burglar bars on the ground floor and some upper windows of houses
      float barsP = (tower || inst) ? 0.0 : (fi < 0.5 ? 0.8 : 0.3);
      float bars = 0.0;
      if (bAll < barsP && lod < 0.5) {
        float pitch = 0.115;
        float vq = abs(fract((xb - 0.5 * bw + 0.5 * ww) / pitch + 0.5) - 0.5) * pitch;
        float vb = 1.0 - smoothstep(0.006, 0.006 + aa * 1.5, vq);
        float hq = abs(fract((yf - sill) / (wh * 0.5) + 0.5) - 0.5) * wh * 0.5;
        float hb = 1.0 - smoothstep(0.008, 0.008 + aa * 1.5, hq);
        bars = max(vb, hb) * gl * (1.0 - smoothstep(0.2, 0.5, lod * 1.0));
      }
      vec3 frameC = bhash(sd, 5.0) > 0.45 ? vec3(0.78) : vec3(0.16, 0.10, 0.07);
      alb = mix(alb, glass, gl);
      alb = mix(alb, frameC * 0.9, frame);
      alb = mix(alb, bhash(sd, 9.0) > 0.5 ? vec3(0.9) : vec3(0.1, 0.1, 0.12), bars * 0.9);
      rough = mix(rough, 0.12, gl * (1.0 - bars));
      glassK = gl * (1.0 - bars);
      #if FACADE_GLASS > 0
      fGlass = glassK;
      fRoomP = vec2(xb, yf);
      fRoom = vec4(bw, fh - 0.18, mix(3.2, 5.5, bhash(bi + 7.0, fi + sd * 17.0)), bhash(bi + floor(hs * 97.0), fi + sd * 53.0));
      fWin = vec4(0.5 * bw - 0.5 * ww, 0.5 * bw + 0.5 * ww, sill, sill + wh);
      fKind = vec4(inst ? 1.0 : 0.0, (inst || bAll > 0.55) ? 1.0 : 0.0, sd, 0.0);
      #endif
      // reveal shadow just outside the opening (top and left read darker) and a lit sill
      float outside = max(dd, 0.0);
      float rv = (1.0 - smoothstep(0.0, 0.09, outside)) * step(0.001, dd) * (1.0 - lod);
      alb *= 1.0 - 0.28 * rv * (yf > sill + 0.5 * wh ? 1.0 : 0.45);
      float sl = step(sill - 0.07, yf) * step(yf, sill) * (1.0 - step(0.5 * ww + 0.08, abs(xb - 0.5 * bw))) * (1.0 - lod);
      alb = mix(alb, alb * 1.12 + 0.03, sl);
      // rain streaks below the sill
      float below = clamp((sill - yf) / 1.4, 0.0, 1.0);
      float inX = 1.0 - smoothstep(0.5 * ww, 0.5 * ww + 0.25, abs(xb - 0.5 * bw));
      float st = vnoise(vec2(u * 15.0 + hs * 20.0, 0.0));
      alb *= 1.0 - 0.20 * (1.0 - below) * step(0.0, sill - yf) * inX * (0.4 + 0.6 * st) * (1.0 - win);
    }
    // curtain-wall towers: spandrel bands between floors, mullions
    if (tower && nowin < 0.5 && ec < 1.5 && fi <= maxFi) {
      float band = step(yf, 0.8) + step(3.15, yf);
      float mull = step(fract(u / 1.5), 0.04) * (1.0 - lod);
      vec3 gl2 = mix(vec3(0.07, 0.10, 0.13), vec3(0.28, 0.36, 0.43), smoothstep(0.8, 3.1, yf)) * (0.8 + 0.4 * bhash(fi, floor(u / 7.5) + sd * 40.0));
      alb = mix(gl2, alb * 0.82, clamp(band, 0.0, 1.0));
      alb = mix(alb, vec3(0.6), mull * 0.5);
      rough = mix(0.14, 0.7, clamp(band, 0.0, 1.0));
      glassK = 1.0 - clamp(band, 0.0, 1.0);
      #if FACADE_GLASS > 0
      // offices behind the curtain wall, a room three panes (4.5 m) wide
      float rx = floor(u / 4.5);
      fGlass = glassK;
      fRoomP = vec2(u - rx * 4.5, yf - 0.05);
      fRoom = vec4(4.5, 3.1, mix(5.0, 8.0, bhash(rx, fi + sd * 11.0)), bhash(rx + sd * 31.0, fi));
      fWin = vec4(0.0, 4.5, 0.75, 3.1);
      fKind = vec4(1.0, 0.0, sd, 0.0);
      #endif
    }
    // unfinished top floor: bare concrete frame, open bays, a block parapet wall at the bottom
    if (unf && nowin < 0.5 && ec < 1.5 && fi > maxFi - 0.5 && fi <= maxFi && x >= 0.0 && x < usable) {
      float colm = step(0.5 * bw - 0.13, abs(xb - 0.5 * bw));
      float low = step(yf, 1.05);
      vec3 conc = vec3(0.42, 0.41, 0.39) * (0.9 + 0.2 * vnoise(vec2(u, v) * 3.0));
      vec3 dark = vec3(0.05, 0.045, 0.04);
      float slab = step(fh - 0.22, yf);
      alb = mix(dark, conc, clamp(colm + low * 0.7 + slab, 0.0, 1.0));
      rough = 0.9;
      #if FACADE_GLASS > 0
      fGlass = 0.0;
      #endif
    }
    // finishes
    float dado = 1.0 - smoothstep(0.8, 0.95, v);
    if (!tower) alb = mix(alb, mix(alb * 0.62, vec3(lum0 * 0.52), 0.45), dado * (cls > 0.5 && cls < 1.5 ? 0.3 : 0.8) * (1.0 - win) * (1.0 - fConc));
    vec3 opA = alb; float opR = rough;                         // (the opening as painted, kept from the wall's finishes)
    if (cls > 0.5 && cls < 1.5) {                              // bare sandcrete block
      alb = mix(alb, vec3(lum0 * 0.9), 0.5);
      float mh = 1.0 - smoothstep(0.0, 0.012 + px, abs(fract(v / 0.2) - 0.5) * 0.2 - 0.088);
      alb *= 1.0 - 0.12 * mh * (1.0 - lod);
      rough = 0.95;
    }
    if (cls > 2.5 && cls < 3.5) {                              // corrugated metal cladding
      alb *= 0.93 + 0.07 * cos(u * 82.7) * (1.0 - lod);
      rough = 0.5;
    }
    alb = mix(alb, opA, fOpen); rough = mix(rough, opR, fOpen);
    // compound walls' finishes (aWall's fourth byte: src/gen/wallStyles.ts WALL_FINISH; 0 on everything else)
    if (wl.w > 0.5 && wl.w < 1.5) {                             // sprayed (tyrolean) render: a coarse stipple (picture 7)
      // (the grain only where a pixel is smaller than it; beyond, a soft mottle of the sprayed coats)
      float st = vnoise(uv * 48.0 + sd * 50.0) * 0.6 + vnoise(uv * 113.0 + 3.1) * 0.4;
      float fine = 1.0 - smoothstep(0.004, 0.014, px);
      alb *= mix(1.0, 0.86 + 0.26 * smoothstep(0.3, 0.7, st), fine) * (0.94 + 0.12 * vnoise(uv * vec2(7.0, 9.0) + sd * 9.0));
      rough = 0.97;
    } else if (wl.w > 1.5 && wl.w < 2.5) {                      // old render: paint peeled to grey cement, damp, drips (picture 8)
      vec3 cement = vec3(0.17, 0.165, 0.15) * (0.8 + 0.4 * vnoise(uv * 5.0 + hs * 3.0));
      // (patches of all sizes, more of them low down)
      float n = fbm(vec2(u * 1.3, v * 1.8) + sd * 37.0 + hs * 11.0) + 0.1 * (1.0 - clamp(v * 0.5, 0.0, 1.0));
      float peel = smoothstep(0.62, 0.65, n + 0.08 * vnoise(uv * 9.0));
      // (rising damp: a ragged band from the ground, darker and higher in places)
      float damp = 1.0 - smoothstep(0.0, 0.18, v - 0.25 - 0.55 * fbm(vec2(u * 0.9, 1.7) + hs * 5.0));
      // (dark drips down from the coping)
      float drip = smoothstep(0.6, 0.85, vnoise(vec2(u * 4.3 + hs * 13.0, 0.5))) * smoothstep(0.9, 2.1, v) * (0.5 + 0.5 * vnoise(vec2(u * 4.3, v * 0.7)));
      alb = mix(alb, cement, max(peel, damp * 0.85));
      alb = mix(alb, cement * 0.55, damp * 0.6 + drip * 0.6);
      // (the coping along its top: a lighter band, a shadow line under its lip; wl.x the wall's height in 5 cm)
      float wh = wl.x * 0.05, cop = smoothstep(wh - 0.075 - aa, wh - 0.075 + aa, v) * step(0.5, wl.x);
      alb = mix(alb, mix(alb, vec3(lum0 * 0.9), 0.35) * 1.06, cop);
      alb *= 1.0 - 0.35 * (1.0 - smoothstep(0.0, 0.03 + aa, abs(v - wh + 0.095))) * (1.0 - lod) * step(0.5, wl.x);
      alb *= 1.0 - 0.25 * (1.0 - smoothstep(0.0, 0.025, abs(n + 0.08 * vnoise(uv * 9.0) - 0.635))) * (1.0 - lod);
      rough = 0.95;
    }
    float dust = (1.0 - smoothstep(0.0, 0.9, v + (vnoise(vec2(u * 2.5, 0.5)) - 0.5) * 0.6)) * 0.42;
    alb = mix(alb, alb * vec3(1.06, 0.78, 0.58) * 0.92, dust * (1.0 - win) * (1.0 - fConc));
    float mot = 0.93 + 0.14 * vnoise(vec2(u * 0.9, v * 1.1) + sd * 40.0);
    alb *= mix(mix(mot, 1.0, lod * 0.7), 1.0, max(fOpen, fConc));
    // night: a share of the openings is lit
    float litW = step(0.6, bhash(bi + floor(sd * 255.0), fi + hs * 13.0)), lit = litW * glassK;
    #if FACADE_GLASS > 1
    fLit = litW;
    if (uFacade.x < 0.5)        // (the glass below lights the rooms, and far off glows as here)
    #endif
    emis += night * lit * mix(vec3(1.0, 0.68, 0.34), vec3(0.78, 0.86, 1.0), step(0.9, bhash(bi, fi + 3.0))) * 1.6;
    if (crkW > 0.0) alb = crackShade(alb, crkA, crkW, px, uv);
  }
`;

/** The M5 shells' surfaces close up: `glass` Quality.facadeGlass (0 painted panes, 1 glass that reflects, 2 and a room
 *  behind each pane), `relief` Quality.facadeRelief (m; 0 none), `ssr` the glass marks itself for the Ultra
 *  reflections pass (lighting/ssr.ts). x: the glass on (1) or as before (0), y: the relief's range; both live, for
 *  A/Bs on one page (tools/looks/facadeprof.mjs) */
/** uShopR: within this distance (m) of the camera the shops' gates are models (src/render/shopGates.ts, Quality.shopGateFar)
 *  and the facade draws every shop's inside behind its opening; 0, none */
export const FACADE = { uFacade: { value: new THREE.Vector2() }, uShopR: { value: 0 } };

/** `m5`: the M5 shells' shader (roofs, class-driven walls; Quality.m5) or the M0 one; `look`: their glass and relief */
/** A pitched roof's parts (surface class trim, Quality.roofParts; wasm/accra-gen roofparts.rs), inside the close-up
 *  block (sT along the part, sB round its profile, sN, sPx, sDist): vWallA = [the roof's kind, its age, the part, its
 *  finish]. Parts 1 fascia and barge boards (painted timber), 2 and 3 a half-round gutter's outside and inside, 4 a
 *  downpipe, 5 a bent sheet ridge cap, 6 half-round ridge tiles, 7 flashing, box gutters and rims; finish 1 galvanised.
 *  The round ones are octagons and fans of a few facets in the mesh: their v counts the facets, so the normal is turned
 *  across each facet as a cylinder's would be (no smooth normals needed, the material is flat-shaded). */
const TRIM_BODY = /* glsl */ `
            float tPart = floor(vWallA.z + 0.5), tGalv = step(0.5, vWallA.w), tAge = vWallA.y / 255.0, tKind = floor(vWallA.x + 0.5);
            float tSd = vStyle.w, tPx = sPx, tu = vUv.x, tv = vUv.y;
            vec3 tAlb = diffuseColor.rgb;
            float tRough = 0.5, tMet = 0.0;
            // rounding: the facet's angle (radians a unit of v) and which way the surface curves
            float tStep = tPart < 2.5 ? 0.6283 : tPart < 3.5 ? -0.6283 : tPart < 4.5 ? 0.7854 : tPart > 5.5 && tPart < 6.5 ? 0.5236 : 0.0;
            if (tStep != 0.0 && tv < 30.0 && tPart > 1.5) {
              float dv = (fract(tv) - 0.5) * abs(tStep);
              normal = normalize(normal * cos(dv) + sB * sin(dv) * sign(tStep));
            }
            float tn = vnoise(vec2(tu * 0.7, tv * 3.0) + tSd * 0.37);           // broad blotches along the part
            if (tPart < 1.5) {
              // painted timber: the paint's sheen going matt and chalky with age, the grain under it, a dark joint where
              // two boards butt (every 4.8 m), the bottom edge grimy
              float tw = fract(tSd * 0.731);
              float grain = vnoise(vec2(tu * 0.9, tv * 55.0) + tSd) * (1.0 - smoothstep(0.004, 0.012, tPx));
              tAlb *= (0.9 + 0.12 * tn) * (0.96 + 0.06 * grain);
              float joint = 1.0 - smoothstep(0.0, 0.006 + tPx, abs(fract(tu / 4.8 + tw) - 0.5) * 4.8 - 2.394);
              tAlb *= 1.0 - 0.45 * joint * (1.0 - smoothstep(0.01, 0.03, tPx));
              float wear = tAge * (0.6 + 0.6 * tn);
              tAlb = mix(tAlb, tAlb * vec3(0.78, 0.76, 0.72) + 0.03, 0.5 * wear);
              tRough = mix(0.45, 0.85, wear);
            } else if (tPart > 7.5) {
              // a parapet's coping (cast concrete or render, painted with the walls): the paint's grain close up, its
              // top gathering algae and dust with age in blotches, the faces less (v: the outer face to 0.09, the top to
              // 0.35, the inner face, then the drip's underside: roofparts.rs parts_parapet)
              float top = step(0.09, tv) * step(tv, 0.35);
              float grain = vnoise(vec2(tu * 6.0, tv * 40.0) + tSd) * (1.0 - smoothstep(0.004, 0.012, tPx));
              tAlb *= 0.92 + 0.1 * tn + 0.05 * grain;
              float dirt = tAge * (0.3 + 0.7 * smoothstep(0.3, 0.8, vnoise(vec2(tu * 1.3, tv * 2.0) + tSd * 1.7))) * mix(0.35, 1.0, top);
              tAlb = mix(tAlb, tAlb * vec3(0.5, 0.52, 0.46) + vec3(0.012, 0.014, 0.008), dirt);
              tAlb *= 1.0 - 0.35 * step(0.44, tv);
              tRough = 0.88;
            } else if (tGalv < 0.5 && (tPart < 4.5 || tPart > 6.5)) {
              // PVC (gutters, box gutters' rims, downpipes): smooth and a little glossy, dirt in streaks along it; the
              // inside of a gutter dark with silt and leaves
              tAlb *= 0.92 + 0.1 * tn;
              tRough = 0.38 + 0.2 * tn;
              if (tPart > 2.5 && tPart < 3.5) { tAlb = mix(tAlb, vec3(0.05, 0.045, 0.035), 0.55 + 0.3 * tn); tRough = 0.8; }
              else tAlb = mix(tAlb, tAlb * vec3(0.7, 0.66, 0.6), smoothstep(0.55, 0.85, vnoise(vec2(tu * 2.5, tv * 0.6) + tSd)) * 0.5);
            } else if (tPart > 5.5 && tPart < 6.5) {
              // half-round ridge tiles (clay, stone-coated): 420 mm long, each a shade of its own, its foot lapped over the
              // next (a dark line and a step), lichen and grime with age
              float tc = tu / 0.42, ti = floor(tc), tf = fract(tc);
              float th = hash12(vec2(ti, tSd * 3.1));
              tAlb *= 0.84 + 0.26 * th;
              float lap = (1.0 - smoothstep(0.0, 0.06, tf)) * (1.0 - smoothstep(0.02, 0.05, tPx));
              tAlb *= 1.0 - 0.35 * lap;
              normal = normalize(normal + sT * (0.6 * lap - 0.08));
              tAlb = mix(tAlb, vec3(0.1, 0.095, 0.08), smoothstep(0.5, 0.9, tn) * tAge * 0.6);
              tRough = 0.82;
            } else {
              // sheet: caps and flashing in the roof's kind (bare zinc rusting with age, galvanised flashing dulling,
              // painted sheet chalking, asbestos going grey-black)
              tRough = 0.45; tMet = 0.0;
              if (tGalv > 0.5 || tKind < 1.5) {
                float rs = rkFbm(vec2(tu * 0.8, tv * 6.0) + tSd * 0.61, tPx * 0.8);
                float rust = smoothstep(0.75 - 0.45 * tAge, 1.0 - 0.35 * tAge, rs + 0.25 * tAge) * step(tPart, 5.5) * step(0.5, tKind) * step(tKind, 1.5);
                tAlb = mix(tAlb * (1.0 - 0.3 * tAge), mix(vec3(0.2, 0.08, 0.034), vec3(0.075, 0.036, 0.02), tn), rust);
                tMet = mix(0.6 - 0.35 * tAge, 0.0, rust);
                tRough = mix(0.4 + 0.3 * tAge, 0.85, rust);
              } else if (tKind > 7.5) {
                tAlb = mix(tAlb * (1.0 - 0.4 * tAge), vec3(0.075, 0.075, 0.066), smoothstep(0.4, 0.9, tn + 0.3 * tAge) * tAge * 0.9);
                tRough = 0.9;
              } else {
                tAlb = mix(tAlb, tAlb * 0.7 + vec3(0.06), tAge * 0.5 * (0.6 + 0.5 * tn));
                tRough = mix(0.42, 0.74, tAge);
              }
              // (a galvanised gutter's inside: silt and leaves)
              if (tPart > 2.5 && tPart < 3.5) { tAlb = mix(tAlb, vec3(0.05, 0.045, 0.035), 0.55 + 0.3 * tn); tRough = 0.8; tMet = 0.0; }
            }
            diffuseColor.rgb = tAlb;
            roughnessFactor = tRough;
            metalnessFactor = tMet;
`;

/** The roof's surface where it has a kind (inside the building material's close-up block, which has worked out the
 *  surface's axes on screen: sT along the eave, sB up the slope, sN, sPx metres a pixel, sDist): parallax within
 *  uRoofKit.x, the normal from the profile, the weathering by its age, the self-shadow within uRoofKit.y */
const ROOF_BODY = /* glsl */ `
            float rk = rKind, rAge = vWallA.y / 255.0, rSd = vStyle.w, rPx = sPx;
            float rHm = rkHmax(rk);
            vec3 rRd = normalize(-vViewPosition);
            vec3 rRt = vec3(dot(rRd, sT), dot(rRd, sB), dot(rRd, sN));
            vec2 q = vUv;
            // parallax: down through the relief from its top (the mesh) to where the ray meets h; faded out over the
            // range's outer 40% by flattening the relief, so nothing pops
            float rMask = fract(rSd * 0.6180339);
            float rPk = uRoofKit.x > 0.0 ? fadeK(uFade[FADE_ROOF_DEPTH], sDist, rMask) : 0.0;
            if (rPk > 0.0 && rRt.z < -0.02) {
              // steps by how far the ray runs through the relief: seen from above or faded down it crosses few
              // bands, so it needs few (from 0.35 of RK_STEPS straight down to all at a grazing look)
              float vz = clamp(-rRt.z, 0.2, 1.0);
              float n = max(3.0, ceil(float(RK_STEPS) * mix(1.0, 0.35, vz) * (0.4 + 0.6 * rPk)));
              vec2 dq = rRt.xy / vz * (rHm * rPk / n);
              float z = 1.0, zp = 1.0, hp = rkH(rk, q, rPx, rSd) / rHm;
              vec2 qp = q;
              for (int i = 0; i < RK_STEPS; i++) {
                if (hp >= z || float(i) >= n) break;
                qp = q; zp = z;
                q += dq; z -= 1.0 / n;
                hp = rkH(rk, q, rPx, rSd) / rHm;
              }
              for (int i = 0; i < RK_REFINE; i++) {
                vec2 qm = 0.5 * (q + qp); float zm = 0.5 * (z + zp);
                if (rkH(rk, qm, rPx, rSd) / rHm >= zm) { q = qm; z = zm; } else { qp = qm; zp = zm; }
              }
            }
            float rH = rkH(rk, q, rPx, rSd), rRel = clamp(rH / rHm, 0.0, 1.0);
            // the normal: h's slope over about a pixel (its box filter); none once every band is gone
            vec2 rSl = vec2(0.0);
            if (rPx < 0.2) {
              float e = max(rPx * 0.7, 0.0008);
              rSl = vec2(rkH(rk, q + vec2(e, 0.0), rPx, rSd) - rkH(rk, q - vec2(e, 0.0), rPx, rSd),
                         rkH(rk, q + vec2(0.0, e), rPx, rSd) - rkH(rk, q - vec2(0.0, e), rPx, rSd)) / (2.0 * e);
            }
            // ---- the surface: its colour, wear and finish by kind and age. Near, from the profile and one field of noise;
            // far (a sheet under two pixels), their average for a few multiplies, the two blended over a band
            vec3 alb = diffuseColor.rgb, base = alb;
            float rough = 0.5, met = 0.0;
            float sMx = max(alb.r, max(alb.g, alb.b)), sMn = min(alb.r, min(alb.g, alb.b));
            float bare = 1.0 - smoothstep(0.035, 0.12, (sMx - sMn) / max(sMx, 1e-3));      // a grey sheet is bare metal
            float rFar = smoothstep(0.22, 0.32, rPx), rDbg = 0.0;
            if (rFar < 1.0) {
            float wn = rkFbm(q * vec2(0.9, 0.22) + rSd * 0.37, rPx * 0.9);
            float dust = (1.0 - smoothstep(0.0, 0.55, rRel)) * 0.35 + wn * 0.4;
            if (rk < 1.5) {
              // galvanised zinc: the whole roof weathers together, rust spreading in broad patches a few metres across
              // from the laps, the nails and the troughs and running down the slope in streaks; the odd sheet was
              // replaced later and is still bright (a tenth of them), the rest a shade apart
              float sheet = floor(q.x / 0.76);
              float hs = hash12(vec2(sheet, rSd)), hs2 = hash12(vec2(sheet + 7.0, rSd));
              float sAge = clamp(rAge * (0.88 + 0.24 * hs2), 0.0, 1.0) * mix(1.0, 0.15, step(0.9, hs));
              alb *= 0.94 + 0.08 * hs2;
              float patchN = rkFbm(q * vec2(0.32, 0.22) + rSd * 0.71, rPx * 0.32);
              float streak = 0.5 * rkFbm(vec2(q.x * 4.5, q.y * 0.3) + rSd * 0.11, rPx * 4.5) + 0.65 * patchN + 0.15 * wn - 0.04;
              float lapD = fract(q.y / 2.44 + hash12(vec2(sheet, rSd)) * 0.2) * 2.44;
              float src = 0.35 * (1.0 - smoothstep(0.0, 0.5, lapD)) + 0.25 * (1.0 - rRel);
              float rust = smoothstep(0.95 - 0.55 * sAge, 1.12 - 0.45 * sAge, streak + src * sAge); rDbg = rust;
              // the rust's own grain: blooms of darker scale, pits, and a darker front where it meets the zinc
              float rv = rkFbm(q * vec2(2.2, 1.4) + rSd * 1.3, rPx * 2.2);
              vec3 rustC = mix(vec3(0.2, 0.08, 0.034), vec3(0.075, 0.036, 0.02), smoothstep(0.3, 0.7, 0.65 * rv + 0.35 * wn));
              rustC *= 1.0 - 0.4 * smoothstep(0.72, 0.86, vnoise(q * 15.0 + rSd)) * rkKeep(0.066, rPx);
              alb = mix(alb * (1.0 - 0.3 * sAge), rustC, rust);
              alb *= 1.0 - 1.2 * rust * (1.0 - rust);
              // dirt and rust gathered along each lap (seen from the air as the sheets' outlines)
              alb *= 1.0 - (0.18 + 0.25 * sAge) * (1.0 - smoothstep(0.0, max(0.04, rPx), lapD)) * rkKeep(2.44, rPx);
              // (zinc dulls to a matte mid-grey long before it rusts: less mirror, more grain)
              met = mix(0.6 - 0.35 * sAge, 0.0, rust);
              rough = mix(0.42 + 0.3 * sAge, 0.85, rust);
              // nails on every fourth crest, at the purlins every 0.9 m
              float cx = fract(q.x / 0.304) * 0.304, cy = fract(q.y / 0.9) * 0.9;
              float nail = 1.0 - smoothstep(0.006, 0.009, length(vec2(min(cx, 0.304 - cx), cy - 0.45)));
              alb = mix(alb, vec3(0.16, 0.08, 0.04) * (0.5 + sAge), nail * rkKeep(0.02, rPx));
            } else if (rk < 4.5) {
              // painted or bare long-span, step tile and standing seam: the paint chalks and fades with age, dust and
              // laterite in the hollows, rust bleeding from the screws and laps of the oldest
              // each sheet (a pan of standing seam) from its own batch, a shade off its neighbours
              float sw = rk < 2.5 ? 1.0 : rk < 3.5 ? 1.1 : 0.42;
              alb *= 0.95 + 0.1 * hash12(vec2(floor(q.x / sw), rSd + 3.0));
              alb = mix(alb, alb * 0.72 + vec3(0.1), rAge * (0.35 + 0.45 * smoothstep(0.2, 0.8, wn)) * (1.0 - bare));
              alb = mix(alb, vec3(0.42, 0.3, 0.2), dust * rAge * 0.45);
              float rr = smoothstep(0.82, 1.0, wn + 0.35 * rAge) * smoothstep(0.55, 1.0, rAge);
              alb = mix(alb, vec3(0.3, 0.12, 0.05), rr * 0.6);
              rough = mix(mix(0.42, 0.36, bare), 0.74, max(rAge * 0.8, rr));
              met = mix(0.1, 0.75, bare) * (1.0 - rr);
              if (rk < 3.5) {
                float P = rk < 2.5 ? 0.178 : 0.203;
                float cy = rk < 2.5 ? fract(q.y / 1.2) * 1.2 - 0.6 : fract(q.y / 0.30) * 0.30 - 0.03;
                float cx = fract(q.x / P) * P - 0.5 * P;
                float scr = 1.0 - smoothstep(0.005, 0.008, length(vec2(cx, cy)));
                alb = mix(alb, alb * 0.55, scr * rkKeep(0.02, rPx));
              }
            } else if (rk < 5.5) {
              // stone-coated: basalt chips in acrylic, the panels each a shade off, the chips catching the light
              vec2 cell = floor(q * 260.0);
              float g2 = hash12(cell + rSd), g3 = hash12(cell + rSd + 17.3);
              float tileId = hash12(vec2(floor(q.x / 1.29 + floor(q.y / 0.37) * 0.5), floor(q.y / 0.37)) + rSd);
              float kc = rkKeep(0.008, rPx);
              alb *= 0.9 + 0.2 * tileId;
              alb = mix(alb, mix(alb * 0.55, alb * 1.7 + 0.03, step(0.5, g2)), 0.55 * step(0.62, abs(g2 - 0.5) * 2.0) * kc);
              alb = mix(alb, vec3(0.3, 0.24, 0.17), dust * rAge * 0.55);
              rSl += (vec2(g2, g3) - 0.5) * 0.9 * kc;
              rough = 0.9; met = 0.0;
            } else if (rk < 6.5) {
              // clay: each tile its own firing, black algae and lichen down the courses with age
              float tid = hash12(vec2(floor(q.x / 0.2), floor(q.y / 0.33)) + rSd);
              alb *= 0.82 + 0.32 * tid;
              float algae = smoothstep(0.45, 0.8, wn + 0.3 * rAge) * rAge;
              alb = mix(alb, vec3(0.1, 0.09, 0.075), algae * 0.75);
              rough = 0.75; met = 0.0;
            } else if (rk < 7.5) {
              // shingle: the tabs in two or three shades, the granules, black streaks of algae
              float row = floor(q.y / 0.143), tab = floor(q.x / 0.25 + hash12(vec2(row, rSd)) * 3.0);
              alb *= 0.8 + 0.35 * hash12(vec2(tab, row) + rSd);
              alb *= mix(1.0, 0.75 + 0.5 * hash12(floor(q * 300.0) + rSd), rkKeep(0.008, rPx));
              alb = mix(alb, vec3(0.12, 0.11, 0.095), smoothstep(0.55, 0.85, rkFbm(vec2(q.x * 1.2, q.y * 0.3) + rSd, rPx * 1.2)) * rAge * 0.7);
              rough = 0.92; met = 0.0;
            } else {
              // asbestos-cement: grey going black with age, the mould running down the corrugations from the laps in
              // streaks, thickest in the troughs; small rosettes of orange lichen in a few sparse clusters
              // (forty years on a sheet is a dark grey, near black in the streaks: albedo ~0.1)
              alb *= (0.9 + 0.12 * wn) * (1.0 - 0.4 * rAge);
              float mst = rkFbm(vec2(q.x * 3.0, q.y * 0.35) + rSd * 0.3, rPx * 3.0);
              float mould = smoothstep(0.42, 0.9, 0.6 * mst + 0.4 * wn + 0.25 * rAge + 0.2 * (1.0 - rRel)) * rAge;
              alb = mix(alb, vec3(0.075, 0.075, 0.066), mould * 0.9); rDbg = mould;
              float lich = smoothstep(0.8, 0.9, vnoise(q * 9.0 + rSd)) * smoothstep(0.5, 0.75, wn) * rAge * rkKeep(0.11, rPx);
              alb = mix(alb, vec3(0.46, 0.34, 0.17), lich * 0.45);
              rough = 0.9; met = 0.0;
            }
            }
            if (rFar > 0.0) {
              // the near look's average: its noise at its mean (0.47), each sheet's hash at its mean
              vec3 fa = base; float fr = 0.5, fm = 0.0, a = rAge;
              float fd = (1.0 - smoothstep(0.0, 0.55, rRel)) * 0.35 + 0.19;
              if (rk < 1.5) {
                // (the share of a noisy field over a threshold: the threshold's band widened by the noise's spread)
                float rust = smoothstep(0.8 - 0.55 * a, 1.27 - 0.45 * a, 0.57 + (0.07 + 0.25 * (1.0 - rRel)) * a);
                fa = mix(fa * 0.98 * (1.0 - 0.3 * a), vec3(0.13, 0.056, 0.026), rust) * (1.0 - 1.2 * rust * (1.0 - rust)) * (1.0 - (0.18 + 0.25 * a) * 0.016);
                fm = mix(0.6 - 0.35 * a, 0.0, rust);
                fr = mix(0.42 + 0.3 * a, 0.85, rust);
              } else if (rk < 4.5) {
                fa = mix(fa, fa * 0.72 + vec3(0.1), a * 0.55 * (1.0 - bare));
                fa = mix(fa, vec3(0.42, 0.3, 0.2), fd * a * 0.45);
                float rr = smoothstep(0.82, 1.0, 0.47 + 0.35 * a) * smoothstep(0.55, 1.0, a);
                fa = mix(fa, vec3(0.3, 0.12, 0.05), rr * 0.6);
                fr = mix(mix(0.42, 0.36, bare), 0.74, max(a * 0.8, rr));
                fm = mix(0.1, 0.75, bare) * (1.0 - rr);
              } else if (rk < 5.5) {
                fa = mix(fa, vec3(0.3, 0.24, 0.17), fd * a * 0.55); fr = 0.9;
              } else if (rk < 6.5) {
                fa = mix(fa * 0.98, vec3(0.1, 0.09, 0.075), smoothstep(0.45, 0.8, 0.47 + 0.3 * a) * a * 0.75); fr = 0.75;
              } else if (rk < 7.5) {
                fa = mix(fa * 0.975, vec3(0.12, 0.11, 0.095), smoothstep(0.55, 0.85, 0.47) * a * 0.7); fr = 0.92;
              } else {
                fa = mix(fa * 0.956 * (1.0 - 0.4 * a), vec3(0.075, 0.075, 0.066), smoothstep(0.3, 1.02, 0.47 + 0.25 * a + 0.2 * (1.0 - rRel)) * a * 0.9); fr = 0.9;
              }
              alb = mix(alb, fa, rFar); rough = mix(rough, fr, rFar); met = mix(met, fm, rFar);
            }
            // the hollows' own shade (the light they do not see): from the height, for nothing
            alb *= mix(0.72, 1.0, rRel);
            rough = clamp(sqrt(rough * rough + rkLost(rk, rPx) * 0.5), 0.05, 1.0);
            // (for the look check, tools/looks/roofring.mjs --uv=1|2: uRoofKit.w 1 each face's u as red bands a metre
            // wide, which must run down the slope; 2 its v as green ones, which must run along the eave; 3 the age in
            // red, the wear noise in green, the kind in blue; 4 the kind's own weathering, its rust or mould, as grey)
            if (uRoofKit.w > 3.5) { alb = vec3(rDbg); rough = 1.0; met = 0.0; }
            else if (uRoofKit.w > 2.5) { alb = vec3(rAge, rkFbm(q * vec2(0.9, 0.22) + rSd * 0.37, rPx * 0.9), rk / 8.0); rough = 1.0; met = 0.0; }
            else if (uRoofKit.w > 0.5) { float b = step(0.5, fract(uRoofKit.w < 1.5 ? vUv.x : vUv.y)); alb = uRoofKit.w < 1.5 ? vec3(0.8 * b, 0.02, 0.02) : vec3(0.02, 0.7 * b, 0.02); rough = 1.0; met = 0.0; }
            diffuseColor.rgb = alb;
            roughnessFactor = rough;
            metalnessFactor = met;
            normal = normalize(sN - rSl.x * sT - rSl.y * sB);
            #if ROOF_KIT > 1 && NUM_DIR_LIGHTS > 0
            // self-shadow: from the hit toward the sun through the relief (the ribs' and courses' shadow lines)
            float rSk = uRoofKit.y > 0.0 ? fadeK(uFade[FADE_ROOF_SHADOW], sDist, rMask) : 0.0;
            if (rSk > 0.0) {
              vec3 rL = directionalLights[0].direction;
              vec3 rLt = vec3(dot(rL, sT), dot(rL, sB), dot(rL, sN));
              float sh = 0.0;
              if (rLt.z > 0.02) {
                sh = 1.0;
                vec2 sq = q; float sz = rRel + 0.02;
                vec2 sdq = rLt.xy / max(rLt.z, 0.08) * (rHm / 8.0);
                for (int i = 0; i < 8; i++) {
                  sq += sdq; sz += 0.125;
                  if (sz > 1.0) break;
                  sh = min(sh, clamp(1.0 - (rkH(rk, sq, rPx, rSd) / rHm - sz) * 12.0, 0.0, 1.0));
                }
              }
              rkSun = mix(1.0, sh, rSk);
            }
            #endif
`;

/** Thatch (kind 9, picked in the editor; Kobina, 22 Dec 2026: "add this tatch to the roof types we have") from afar and
 *  where the roofs' parts are not drawn: the straw's own shader (src/surface/thatch.ts) with no scan and no sampler, its
 *  mean colour in its bundles, courses, creases and weather, on the thick shell of wasm/accra-gen thatch_shell.rs. The
 *  near form is a mesh of its own in the hand-built models' material (src/stream/layers.ts strawMesh); on Low and Medium
 *  this one is all there is, so near the eye it has its butts' ragged edges and its straws too. */
const THATCH_FAR_GLSL = /* glsl */ `
  #define hh12 hash12
  // (value noise on the hash, as src/surface/beach.ts has it for the hand-built models)
  float bfN(vec2 p) {
    vec2 i = floor(p), f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hh12(i), hh12(i + vec2(1.0, 0.0)), f.x), mix(hh12(i + vec2(0.0, 1.0)), hh12(i + 1.0), f.x), f.y);
  }
  ${THATCH_GLSL}
  // uv: metres along the eave and up the slope, its courses the straw's; cut: the roof's cut edges, v up them; w: where
  // it is in the world
  ThOut thatchFar(vec2 uv, vec2 gx, vec2 gy, bool cut, bool cap, float age, vec3 base, vec3 w, float px) {
    float v = uv.y / TH_C, m = cut ? 0.0 : floor(v + 0.5), rag = 0.0, straws = 1.0;
    if (px < 0.05) {
      // the butts' edge: ragged by the hank, the pinch and the straw; the straws themselves
      float k1 = 1.0 - smoothstep(0.012, 0.05, px), k2 = 1.0 - smoothstep(0.003, 0.014, px);
      float a = th1(uv.x / 0.25, m + 4.0) - 0.5, b = th1(uv.x / 0.06, m) - 0.5, c = th1(uv.x / 0.014, m + 9.0) - 0.5;
      rag = ((0.20 * a + 0.16 * b) * k1 + 0.12 * c * k2) * (cap ? 0.6 : 1.0);
      float n = cut ? 0.0 : floor(v + rag * (1.0 - 2.0 * abs(v - m)));
      float lean = v * 0.7 * (hh12(vec2(n, 3.0)) - 0.5);
      straws = 1.0 + k1 * 0.22 * (th1(uv.x / 0.052 + v * 0.13, n + 5.0) - 0.5) + k2 * 0.55 * (th1(uv.x / 0.011 + lean, n + 3.0) - 0.5);
      // (and their ends, a hand long each: without them a course is a row of planks)
      float sx = uv.x / 0.017 + lean, si = floor(sx), sg = abs(fract(sx) * 2.0 - 1.0), sv = v * 3.2 + hh12(vec2(si, n + 13.0)) * 7.0;
      straws += (1.0 - smoothstep(0.006, 0.024, px)) * (0.06 + 0.40 * (hh12(vec2(si, floor(sv))) - 0.5) - 0.15 * smoothstep(0.75, 1.0, fract(sv)) - 0.26 * sg * sg * sg);
    }
    // (close to, where Low and Medium have nothing else: the shade under a course's butts is a thin line, as on the straw)
    float at = max(v + rag * (1.0 - 2.0 * abs(v - m)), 1e-3), f = fract(at);
    if (px < 0.05) at += (1.0 - smoothstep(0.02, 0.05, px)) * ((f < 0.78 ? f * 0.64 : 0.5 + (f - 0.78) * 1.909) - f);
    ThOut o = thatchAt(vec2(uv.x, cut ? 0.2 : at), gx, gy, 0.0, age, base, vec3(0.0, 0.0, 1.0),
      w.xz + w.y * vec2(0.6, 0.35), px, 0.0, 0.0);
    // (an edge: the fringe that hangs over it down to its ragged ends, the cut ends under it in their shade)
    if (cut) o.col *= mix(0.34, 0.94, smoothstep(-0.03 - px, 0.03 + px, (v - 0.36 - 1.3 * rag) * TH_C));
    // the straw over a ridge, two flat faces of the shell: lit as one roll, from the slope's own way at its foot to upright
    else if (cap) o.tn.y += mix(0.2, 0.9, clamp((v - m + 0.16) / 0.63, 0.0, 1.0));
    // (the strips past each course lie flatter than the slope and catch the light: measured on the near form)
    else o.tn.y += 0.095;
    // (the straw over a ridge lies on the roof: only a soft shade along its foot)
    if (cap && v + rag * (1.0 - 2.0 * abs(v - m)) < m) o.col *= 1.8;
    o.col *= 1.06 * straws;
    return o;
  }
`;
/** (vWallA: the kind, its age, the part: 0 the slopes, 0.24 the straw over the ridges, 0.55 the cut ends at the edges) */
const THATCH_FAR_BODY = /* glsl */ `
            ThOut th = thatchFar(vUv, sU0, sU1, vWallA.z > 0.5, vWallA.z > 0.1, vWallA.y / 255.0, diffuseColor.rgb, vHazeW, sPx);
            diffuseColor.rgb = th.col;
            roughnessFactor = th.ruf;
            metalnessFactor = 0.0;
            accraSpec = 0.6; accraWetGloss = 0.3;                       // (straw soaks the rain up)
            normal = normalize(sT * th.tn.x + sB * th.tn.y + sN * th.tn.z);
`;

/** the same on the plain shells of Low and Medium, which have no attributes to say so but their v (wasm thatch_shell.rs
 *  plain_uvs): the age and the cut edges in its steps of 128, the metres up the roof in the rest (fdx, fdy: three's flat
 *  shading has them) */
const THATCH_PLAIN_BODY = /* glsl */ `
            float tv = -vUv.y - 1000.0, tk = floor(tv / 128.0);
            tG0.y = -tG0.y; tG1.y = -tG1.y;
            vec3 tC1 = cross(-fdy, normal), tC0 = cross(normal, -fdx);
            vec3 tT = tC1 * tG0.x + tC0 * tG1.x, tB = tC1 * tG0.y + tC0 * tG1.y;
            tT *= inversesqrt(max(dot(tT, tT), 1e-24));
            tB *= inversesqrt(max(dot(tB, tB), 1e-24));
            ThOut th = thatchFar(vec2(vUv.x, tv - tk * 128.0 - 1.0), tG0, tG1, tk > 15.5 && tk < 31.5, tk > 31.5, mod(tk, 16.0) / 15.0, diffuseColor.rgb, vHazeW, max(max(length(tG0), length(tG1)), 1e-5));
            diffuseColor.rgb = th.col;
            roughnessFactor = th.ruf;
            accraSpec = 0.6; accraWetGloss = 0.3;
            normal = normalize(tT * th.tn.x + tB * th.tn.y + normal * th.tn.z);
`;

/** Quality.roofDepth, roofShadow: the roofs' parallax and self-shadow ranges (m), live (setRoofRanges); z 1 draws
 *  every roof as before the kinds, on the same geometry (tools/looks/roofprof.mjs measures the kinds' cost with it) */
export const ROOF_KIT_U = { uRoofKit: { value: new THREE.Vector4() } };
export function setRoofRanges(depth: number, shadow: number): void {
  ROOF_KIT_U.uRoofKit.value.set(depth, shadow, 0, 0);
  setFadeReach('roofDepth', depth);
  setFadeReach('roofShadow', shadow);
}

/** the roads' floating origin as a flat roof's metres (east, north): read when a program's uniforms are set */
const concOrigin = (u: RoadUniforms): { value: THREE.Vector2 } => {
  const v = new THREE.Vector2();
  return { get value() { const o = u.uOrigin.value as THREE.Vector3; return v.set(o.x, -o.z); } };
};

export function createBuildingMaterial(shared: SharedUniforms, m5: boolean, look: { glass: number; relief: number; ssr: boolean; roofKit: number; openings?: number; openU?: OpeningsUniforms | null; conc?: RoadUniforms | null; shops?: { level: number; u: ShopStockUniforms } | null; near?: number } = { glass: 0, relief: 0, ssr: false, roofKit: 0 }): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 });
  const glass = m5 ? look.glass : 0, relief = m5 && look.relief > 0, ssr = glass > 0 && look.ssr;
  const roofKit = m5 ? Math.min(2, Math.max(0, look.roofKit | 0)) : 0;
  // (Quality.openings: the buildings' own doors and windows, from the records in look.openU; 0 without them)
  const openings = m5 && look.openU ? Math.min(2, Math.max(0, (look.openings ?? 0) | 0)) : 0;
  // (Quality.concrete: the buildings whose walls or flat roof are concrete with a look of their own, drawn by
  // src/surface/glsl.ts from the look in their openings record; needs the close-up block's surface directions)
  const conc = openings > 0 && (relief || glass > 0 || roofKit > 0) && look.conc ? look.conc : null;
  // (Quality.shopRoom: what the shops sell, behind their openings; its kind and how full from the openings' record)
  const shops = openings > 0 && glass > 0 && look.shops && look.shops.level > 0 ? look.shops : null;
  m.defines = { USE_UV: '', SHOP_ROOM: shops?.level ?? 0, FACADE_GLASS: glass, FACADE_RELIEF: relief ? 1 : 0, ROOF_KIT: roofKit, RK_STEPS: roofKit > 1 ? 16 : 8, RK_REFINE: roofKit > 1 ? 4 : 3, OPENINGS: openings, CONC: conc ? 1 : 0 };
  if (m5) (m.defines as Record<string, string>).M5 = '';
  // (Quality.openNear, without M5: `near`, how far the buildings open at the ground are drawn open. Their closed blocks, alpha
  // 0, are dithered into their open forms, alpha 1, over its last third, by the distance from the camera to the building's box,
  // so a building changes as one: by each pixel's own, its near side was open while its far side was still closed, and the sky
  // showed between. What does not show at all is put outside the view by its vertices. src/stream/openLayer.ts)
  const near = m5 ? 0 : look.near ?? 0;
  if (near) { (m.defines as Record<string, string>).OPEN_NEAR = `vec2(${(near * 0.62).toFixed(1)}, ${(near * 0.9).toFixed(1)})`; m.side = THREE.DoubleSide; }
  if (ssr) (m.defines as Record<string, string>).FACADE_SSR = '';
  FACADE.uFacade.value.set(glass > 0 ? 1 : 0, relief ? look.relief : 0);
  const rt = relief ? reliefTexture() : null;
  m.customProgramCacheKey = () => (m5 ? `building-m5-${glass}${relief ? 1 : 0}${ssr ? 1 : 0}${roofKit}${openings}${conc ? 'c' : ''}s${shops?.level ?? 0}` : near ? 'building-m0-open' : 'building-m0');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNight: shared.uNight, uHaze: shared.uHaze, uFadeR: shared.uFadeR, uFacade: FACADE.uFacade, uShopR: FACADE.uShopR, ...CITY_PROBE, ...ROOF_KIT_U, uFade: fadeUniform,
      uRelief: { value: rt?.tex ?? null }, uReliefG: { value: rt?.g ?? new THREE.Vector2() } });
    if (openings > 0 && look.openU) Object.assign(sh.uniforms, look.openU);
    if (shops) Object.assign(sh.uniforms, shops.u);
    if (conc) {
      Object.assign(sh.uniforms, concUniforms, { uConcO: concOrigin(conc), uWearNoise: conc.uWearNoise });
      sh.fragmentShader = sh.fragmentShader.replace('#include <aomap_fragment>', `#include <aomap_fragment>
        reflectedLight.indirectDiffuse *= ccAO;
        reflectedLight.indirectSpecular *= mix(1.0, ccAO, 0.6);`);
    }
    wetPatch(sh, shared);
    if (roofKit > 1) {
      // the roofs' self-shadow darkens the sun only (not the sky): after each directional light's own shadow
      const at = 'getDirectionalLightInfo( directionalLight, directLight );';
      const chunk = THREE.ShaderChunk.lights_fragment_begin;
      if (!chunk.includes(at)) throw new Error('roofs: three\'s light loop changed');
      sh.fragmentShader = sh.fragmentShader.replace('#include <lights_fragment_begin>', chunk.replace(at, `${at}\n\t\tdirectLight.color *= rkSun;`));
    }
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHazeW;\n#ifdef OPEN_NEAR\nattribute vec4 aAround;\nvarying vec2 vOpenF;\n#endif\n#ifdef M5\nattribute vec4 aStyle;\nattribute vec4 aWall;\nvarying vec4 vStyle;\nvarying vec4 vWallA;\n#if OPENINGS > 0\n' + OPENINGS_VERT_PARS + '\n#endif\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHazeW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#ifdef M5\nvStyle = aStyle;\nvWallA = aWall;\n#if OPENINGS > 0\n' + OPENINGS_VERT + '\n#endif\n#endif')
      // (a crack's strip lies on its wall's face: drawn a hair nearer along the view ray, so it covers the face without
      // moving on screen: src/destruct/crackStrips.ts)
      .replace('#include <project_vertex>', /* glsl */ `#include <project_vertex>
        #ifdef M5
        if (aWall.w > 7.5) { mvPosition.xyz *= 0.9995; gl_Position = projectionMatrix * mvPosition; }
        #endif
        #ifdef OPEN_NEAR
        {
          // (the ground it stands on: a corner less its height over it; the first metres above count for nothing)
          vec3 oD = vec3(max(aAround.xy * 2.0 - cameraPosition.xz, cameraPosition.xz - aAround.zw * 2.0), cameraPosition.y - (position.y - max(uv.y, 0.0)) - 40.0);
          vOpenF = vec2(smoothstep(OPEN_NEAR.x, OPEN_NEAR.y, length(max(oD, 0.0))), color.a);
          if (vOpenF.y < 0.5 ? vOpenF.x <= 0.0 : vOpenF.x >= 1.0) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          else if (color.a > 0.5 && color.a < 0.99) {
            // (a face laid on another, up to three deep, 40 less each: pressed into one plane with it, it is drawn nearer the eye)
            float oL = length(mvPosition.xyz);
            mvPosition.xyz *= 1.0 - min((1.0 - color.a) * 6.375 * max(0.0008, 0.015 / oL), 0.05); /* core: room 1 */
            gl_Position = projectionMatrix * mvPosition;
          }
        }
        #endif`);
    if (m5 && (glass > 0 || relief)) {
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <envmap_physical_pars_fragment>', `#include <envmap_physical_pars_fragment>\n${SURFACE_GLSL}`)
        .replace('#include <lights_fragment_maps>', /* glsl */ `#include <lights_fragment_maps>
        #if FACADE_GLASS > 0 && defined( RE_IndirectSpecular ) && defined( ENVMAP_TYPE_CUBE_UV )
        if (fGlass > 0.004 && uFacade.x > 0.0) {
          // the glass sees the city: the lighting's probe where one is captured; else the sky environment above the
          // horizon and, below it (where the sky dome is only horizon colour), hazy city and sunlit ground
          vec3 gRv = inverseTransformDirection(reflect(-geometryViewDir, geometryNormal), viewMatrix);
          vec3 gEnv;
          if (uProbeInfo.w > 0.5) gEnv = probeCity(gRv, material.roughness) * envMapIntensity;
          else gEnv = radiance * mix(mix(vec3(0.62, 0.6, 0.58), vec3(0.5, 0.44, 0.37), smoothstep(-0.02, -0.45, gRv.y)), vec3(1.0), smoothstep(-0.03, 0.06, gRv.y));
          radiance = mix(radiance, gEnv, fGlass);
        }
        #endif`)
        .replace('#include <dithering_fragment>', /* glsl */ `#include <dithering_fragment>
        #ifdef FACADE_SSR
        // (lighting/ssr.ts GLASS_ALPHA_GLSL; only the offices' curtain walls within 250 m: the pass marches 40 steps for
        // each marked pixel, and a house's small panes gain little from it over the probe)
        if (fGlass > 0.5 && fKind.x > 0.5 && uFacade.x > 0.0 && length(vHazeW - cameraPosition) < 250.0) gl_FragColor.a = 0.25 + 0.5 * fRefl;
        #endif`);
    }
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <fog_fragment>', HAZE_FOG)
      .replace('#include <clipping_planes_fragment>', /* glsl */ `#include <clipping_planes_fragment>
        {
          // screen-door fade at the streaming edge (M2's TAA will smooth it)
          float fd = length(vHazeW.xz - cameraPosition.xz);
          float fade = smoothstep(uFadeR * 0.86, uFadeR * 0.99, fd);
          // interleaved gradient noise: no visible hatching, unlike an ordered pattern
          float ign = fract(52.9829189 * fract(dot(floor(gl_FragCoord.xy), vec2(0.06711056, 0.00583715))));
          if (fade > ign + 0.001) discard;
          #ifdef OPEN_NEAR
          if (vOpenF.y < 0.5 ? ign >= vOpenF.x : ign < vOpenF.x) discard;
          #endif
        }`)
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 vHazeW;
        #ifdef OPEN_NEAR
        varying vec2 vOpenF;
        #endif
        ${HAZE_PARS}
        uniform float uFadeR;
        uniform float uNight;
        float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
        #ifdef M5
        varying vec4 vStyle;
        varying vec4 vWallA;
        uniform vec2 uFacade;
        uniform float uShopR;
        ${NOISE_GLSL}
        ${CRACK_GLSL}
        #if SHOP_ROOM > 0
        ${SHOP_ROOM_GLSL}
        float fShop = 0.0; vec4 fShopB = vec4(0.0); vec2 fShopP = vec2(0.0);
        #endif
        ${FACADE_GLSL}
        #if ROOF_KIT > 0 || CONC > 0
        ${FADE_GLSL}
        #endif
        #if CONC > 0
        float ccAO = 1.0;
        uniform mediump sampler2DArray uCA; uniform mediump sampler2DArray uCN; uniform mediump sampler2DArray uCO;
        uniform vec4 uCMean[5];
        uniform sampler2D uWearNoise;
        uniform vec2 uConcO;
        vec4 nz4(vec2 p, int salt){ return textureLod(uWearNoise, (p + vec2(float(salt) * 7.31, float(salt) * 3.17)) * ${(1 / NOISE_CELLS).toFixed(6)}, 0.0); }
        ${ANTI_TILE_GLSL}
        ${CONC_GLSL}
        #endif
        ${ROOF_GLSL}
        #endif
        #if !defined(M5) || ROOF_KIT > 0
        ${THATCH_FAR_GLSL}
        #endif`)
      .replace('#include <emissivemap_fragment>', /* glsl */ `#include <emissivemap_fragment>
        {
          vec3 upV = normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz);
          float isRoof = step(0.35, dot(normal, upV));
          float noWin = step(5000.0, vUv.x);            // kiosks, sheds, warehouses, gables
          #ifdef M5
          // M5: the surface class and building type come from the style attribute (src/gen/buildingsM5.ts CLS)
          float cls = floor(vStyle.x + 0.5);
          float typ = floor(vStyle.y + 0.5);
          float roofCls = step(5.5, cls) * step(cls, 8.5);
          float trim = step(10.5, cls) * step(cls, 11.5);                       // a roof's parts (Quality.roofParts)
          isRoof = max(roofCls, step(4.5, cls) * step(cls, 5.5) * isRoof);      // parapet caps count as roof, parapet faces as wall
          isRoof = max(isRoof, trim);
          noWin = max(noWin, max(step(2.5, cls) * step(cls, 3.5), max(step(3.5, cls), 0.0)));   // metal, gables, parapets, roofs, undersides
          noWin = max(noWin, step(6.5, typ) * step(typ, 10.5) + step(20.5, typ) * step(typ, 23.5));   // kiosks, huts, sheds, warehouses, fuel canopies, carports, construction
          noWin = min(noWin, 1.0);
          float pxm = max(max(fwidth(vUv.x), fwidth(vUv.y)), 1e-4);
          #if OPENINGS > 1
          {
            // the view across the wall per metre of depth behind it (x along u, y up v), for the openings' reveals; its
            // weight fades out by OP_DEPTH_R (derivatives here, outside every branch)
            vec3 oP0 = dFdx(-vViewPosition), oP1 = dFdy(-vViewPosition);
            vec2 oU0 = dFdx(vUv), oU1 = dFdy(vUv);
            vec3 oT = cross(oP1, normal) * oU0.x + cross(normal, oP0) * oU1.x, oB = cross(oP1, normal) * oU0.y + cross(normal, oP0) * oU1.y;
            oT *= inversesqrt(max(dot(oT, oT), 1e-24));
            oB *= inversesqrt(max(dot(oB, oB), 1e-24));
            vec3 oD = normalize(-vViewPosition);
            float oN = max(-dot(oD, normal), 0.2);
            opPar = vec3(clamp(vec2(dot(oD, oT), dot(oD, oB)) / oN, -3.0, 3.0), 1.0 - smoothstep(25.0, 40.0, length(vViewPosition)));
          }
          #endif
          #if CONC > 0
          vec2 ccSl = vec2(0.0);
          if (vOpX.y > 4095.5 && trim < 0.5) {
            // concrete with a look of its own (src/gen/buildingConcrete.ts): its walls (the flag's 1), gables and
            // undersides, or a flat roof's slab and its parapet's inside (2). The wall's windows and doors go over it below
            float ccF = floor(vOpX.y / 4096.0);
            bool ccDeck = cls > 7.5 && cls < 8.5, ccPar = cls > 4.5 && cls < 5.5;
            bool ccWall = cls < 0.5 || (cls > 3.5 && cls < 5.5) || (cls > 8.5 && cls < 9.5);
            if ((ccWall && mod(ccF, 2.0) > 0.5) || ((ccDeck || ccPar) && ccF > 1.5)) {
              opAt = ivec2(vOpX.zw);
              vec4 cT = opTex(4);
              vec3 cN = inverseTransformDirection(normal, viewMatrix);
              bool cUp = cN.y > 0.7, cDown = cN.y < -0.7;
              // (the walls' top over this point: the runs start there)
              vec2 cH = vec2(ccDeck || cDown ? 10.0 : vUv.y, max((floor(cT.z / 4.0) * 256.0 + cT.w) * 0.05 - vHazeW.y, 0.0));
              if (cUp) cH.y = 0.0;
              // (a wall starts its metres at its corner: each shifted its own way, or every wall would begin alike; a
              // parapet's cap and a soffit have no metres of their own and take the plain colour)
              vec2 cP = ccDeck ? vUv : vec2(mod(vUv.x, 5000.0), vUv.y), cO = ccDeck ? uConcO : vec2(floor(vStyle.w) * 3.7 + floor(vWallA.z) * 1.9, 0.0);
              float cDist = length(vViewPosition), cPx = max(length(dFdx(vViewPosition)), length(dFdy(vViewPosition)));
              vec3 cAlb; float cRough, cAo;
              concSurface(opTex(12), opTex(13), opTex(14), cP, cO, cH, cN, cUp, cDown, (cUp && ccPar) || cDown ? 1e4 : cDist, cPx,
                nz4(vHazeW.xz * 0.09, 53).g, cAlb, cRough, cAo, ccSl);
              ccSl *= mix(0.25, 1.0, smoothstep(0.1, 0.55, abs(dot(normal, normalize(vViewPosition)))));
              diffuseColor.rgb = cAlb * vec3(${(255 / 214).toFixed(4)}, ${(255 / 212).toFixed(4)}, ${(255 / 206).toFixed(4)});
              roughnessFactor = cRough; ccAO = cAo; fConc = 1.0;
            }
          }
          #endif
          if (roofCls < 0.5 && trim < 0.5) {
            facade(diffuseColor.rgb, roughnessFactor, totalEmissiveRadiance, vUv, pxm, cls, typ, noWin, vStyle, vWallA, uNight);
            if (vWallA.w > 3.5 && vWallA.w < 4.5) metalnessFactor = 0.3;                // (galvanised steel)
          }
          // (a roof with a kind, Quality.roofKit, is drawn below from its profile)
          float rKind = 0.0;
          #if ROOF_KIT > 0
          rKind = roofCls > 0.5 && uRoofKit.z < 0.5 ? floor(vWallA.x + 0.5) : 0.0;
          #endif
          if (roofCls > 0.5 && rKind < 0.5 && fConc < 0.5) {
            // roof surfaces: uv = (metres along the eave, metres up the slope); flat roofs use world metres
            vec2 rs = vUv;
            float seedR = vStyle.w / 255.0;
            float fw = max(fwidth(rs.x), 1e-4);                 // metres per pixel
            if (cls < 6.5) {
              // corrugated sheet: sheets ~0.85 m wide and ~2.4 m long laid with a stagger, ribs every 7.6 cm
              float sheet = floor(rs.x / 0.85);
              float lap = floor(rs.y / 2.4 + hash12(vec2(sheet, seedR * 91.0)) * 0.9);
              float hs = hash12(vec2(sheet + seedR * 57.3, lap));
              float rib = 0.5 + 0.5 * cos(rs.x * 82.7);
              diffuseColor.rgb *= 1.0 - 0.16 * rib * (1.0 - smoothstep(0.012, 0.05, fw));
              float fsm = smoothstep(0.012, 0.05, fw);
              #if FACADE_RELIEF
              // (with the relief: sheets of one batch differ a little, and rust runs down the slope from the laps)
              diffuseColor.rgb *= 0.93 + 0.12 * hs;
              float blot = fbm(rs * vec2(1.2, 0.16) + seedR * 40.0) + 0.12 * (1.0 - smoothstep(0.0, 0.7, fract(rs.y / 2.4 + hash12(vec2(sheet, seedR * 91.0)) * 0.9) * 2.4));
              #else
              diffuseColor.rgb *= 0.84 + 0.30 * hs;
              float blot = fbm(rs * vec2(0.55, 0.42) + seedR * 40.0);
              #endif
              float rust = smoothstep(0.50, 0.74, blot) * (0.2 + 0.7 * hash12(vec2(seedR * 33.0, 5.0)));
              diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.34, 0.14, 0.07), rust * 0.65);
              float seam = (1.0 - smoothstep(0.0, 0.05, abs(fract(rs.y / 2.4 + hash12(vec2(sheet, seedR * 91.0)) * 0.9) - 0.0) * 2.4));
              diffuseColor.rgb *= 1.0 - 0.20 * seam * (1.0 - fsm);
              diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * (0.92 + 0.16 * vnoise(rs * 6.0)), 1.0 - fsm);
              roughnessFactor = mix(0.42, 0.72, rust);
            } else if (cls < 7.5) {
              // clay tiles: courses every 0.33 m, columns every 0.22 m
              vec2 tc = vec2(rs.x / 0.22, rs.y / 0.33);
              vec2 ti = floor(tc), tf = fract(tc);
              float ht = hash12(ti + seedR * 29.0);
              diffuseColor.rgb *= 0.82 + 0.3 * ht;
              float grout = (1.0 - smoothstep(0.0, 0.12, tf.y)) * (1.0 - smoothstep(0.02, 0.05, fw));
              diffuseColor.rgb *= 1.0 - 0.28 * grout;
              diffuseColor.rgb *= 1.0 - 0.10 * (1.0 - smoothstep(0.02, 0.05, fw)) * smoothstep(0.85, 1.0, tf.x);
              roughnessFactor = 0.8;
            } else {
              // flat concrete roof: mottling and rain staining in world metres
              float mott = fbm(rs * 0.35 + seedR * 20.0);
              diffuseColor.rgb *= 0.78 + 0.4 * mott;
              float stain = smoothstep(0.55, 0.8, fbm(rs * vec2(0.9, 0.12) + seedR * 7.0));
              diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * vec3(0.62, 0.58, 0.52), stain * 0.55);
              roughnessFactor = 0.9;
            }
          }
          #if FACADE_RELIEF || FACADE_GLASS > 0 || ROOF_KIT > 0
          // ---- close up (Quality.facadeRelief, facadeGlass; surfaces.ts). The surface's own directions on screen
          // first, outside any branch: +u (along the wall or the eave) and +v (up the wall or the slope), view space
          vec3 sP0 = dFdx(-vViewPosition), sP1 = dFdy(-vViewPosition);
          vec2 sU0 = dFdx(vUv), sU1 = dFdy(vUv);
          vec3 sN = normal;
          vec3 sC1 = cross(sP1, sN), sC0 = cross(sN, sP0);
          vec3 sT = sC1 * sU0.x + sC0 * sU1.x, sB = sC1 * sU0.y + sC0 * sU1.y;
          sT *= inversesqrt(max(dot(sT, sT), 1e-24));
          sB *= inversesqrt(max(dot(sB, sB), 1e-24));
          float sPx = max(max(length(sU0), length(sU1)), 1e-5);            // metres a pixel
          float sDist = length(vHazeW - cameraPosition);
          #endif
          #if CONC > 0
          if (fConc > 0.5) {
            // (the concrete's own relief, not on the glass or a door)
            float cK = (1.0 - fGlass) * (1.0 - fOpen);
            normal = normalize(normal + 0.9 * cK * (ccSl.x * sT + ccSl.y * sB));
            ccAO = mix(1.0, ccAO, cK);
          }
          #endif
          #if ROOF_KIT > 0
          if (rKind > 8.5) {
            ${THATCH_FAR_BODY}
          } else if (rKind > 0.5) {
            ${ROOF_BODY}
          }
          if (trim > 0.5) {
            ${TRIM_BODY}
          }
          #endif
          #if FACADE_RELIEF
          if (sDist < uFacade.y && fGlass < 0.999 && rKind < 0.5 && trim < 0.5 && fConc < 0.5) {
            // the normal bent by the surface's relief at two scales, gone where the camera is beyond the range; the
            // mipmaps take the relief out as it gets smaller than a pixel. Hollows a little darker.
            float sK = (1.0 - smoothstep(uFacade.y * 0.55, uFacade.y, sDist)) * (1.0 - fGlass) * (1.0 - fOpen);
            vec2 sSl = vec2(0.0);
            float sMx = max(diffuseColor.r, max(diffuseColor.g, diffuseColor.b)), sMn = min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b));
            float sGalv = 1.0 - smoothstep(0.035, 0.12, (sMx - sMn) / max(sMx, 1e-3));     // a grey sheet is bare zinc
            if (roofCls > 0.5 && cls < 6.5) {
              // corrugated sheet: ribs every 7.6 cm down the slope (their profile across u, 18 mm deep) and the
              // sheet's dents; ribs smaller than a pixel spread the sun's highlight across the sheet instead
              float rib = 1.0 - smoothstep(0.012, 0.045, sPx);
              sSl.x = -0.62 * sin(vUv.x * 82.7) * rib;
              sSl += reliefAt(vUv, 1.9, 0.0, 0.006, sU0, sU1).xy;
              float bare = smoothstep(0.62, 0.42, roughnessFactor);       // (the roof code above: 0.42 bare, 0.72 rust)
              metalnessFactor = mix(metalnessFactor, 0.8 * sGalv * bare, sK);
              roughnessFactor = mix(roughnessFactor, max(roughnessFactor, mix(0.36, 0.5, 1.0 - rib)), sK);
            } else if (roofCls > 0.5 && cls < 7.5) {
              // clay tiles: each course resting on the one below (tipped, a step every 0.33 m), the pans' curve
              float cv = fract(vUv.y / 0.33), tl = 1.0 - smoothstep(0.02, 0.06, sPx);
              sSl.y = (-0.12 + 0.9 * (1.0 - smoothstep(0.0, 0.08, cv))) * tl;
              sSl.x = -0.3 * sin(vUv.x * 28.56) * tl;
              sSl += reliefAt(vUv, 0.6, 1.0, 0.0008, sU0, sU1).xy;
            } else if (roofCls > 0.5) {
              // a flat concrete roof's screed: pores, the trowel's sweep
              vec4 c0 = reliefAt(vUv, 0.8, 1.0, 0.0018, sU0, sU1), c1 = reliefAt(vUv, 4.3, 0.0, 0.006, sU0, sU1);
              sSl = c0.xy + c1.xy;
              diffuseColor.rgb *= 1.0 - (0.22 * step(0.75, c0.w) + 0.08 * (0.5 - c0.z)) * sK;
            } else if (cls > 0.5 && cls < 1.5) {
              // bare sandcrete block: open pores and coarse sand, the joints raked back between 450 x 200 mm blocks
              vec4 b0 = reliefAt(vUv, 0.7, 1.0, 0.0045, sU0, sU1), b1 = reliefAt(vUv + 1.3, 1.7, 0.0, 0.005, sU0, sU1);
              sSl = b0.xy + b1.xy;
              float jl = 1.0 - smoothstep(0.003, 0.008, sPx);
              if (jl > 0.0) {
                float cy = vUv.y / 0.2, row = floor(cy), cx = vUv.x / 0.45 + 0.5 * mod(row, 2.0);
                float dy = (fract(cy) - 0.5) * 0.2, dx = (fract(cx) - 0.5) * 0.45;
                // across a joint the face drops 6 mm in 8 mm: the slope's sign by which side of it the pixel is
                float ey = 0.1 - abs(dy), ex = 0.225 - abs(dx);
                sSl.y += sign(dy) * 0.7 * (1.0 - smoothstep(0.004, 0.012, ey)) * step(0.002, ey) * jl;
                sSl.x += sign(dx) * 0.7 * (1.0 - smoothstep(0.004, 0.012, ex)) * step(0.002, ex) * jl;
                diffuseColor.rgb *= 1.0 - 0.25 * (1.0 - smoothstep(0.003, 0.006, min(ey, ex))) * jl;
              }
              diffuseColor.rgb *= 1.0 - (0.3 * step(0.75, b0.w) + 0.1 * (0.5 - b0.z)) * sK;
            } else if (cls > 2.5 && cls < 3.5) {
              // metal sheeting: the corrugation's profile across u, bare zinc where the sheet is grey
              float rib = 1.0 - smoothstep(0.012, 0.045, sPx);
              sSl.x = -0.62 * sin(vUv.x * 82.7) * rib;
              sSl += reliefAt(vUv, 2.3, 0.0, 0.004, sU0, sU1).xy;
              metalnessFactor = mix(metalnessFactor, 0.75 * sGalv, sK);
              roughnessFactor = mix(roughnessFactor, mix(0.34, 0.5, 1.0 - rib), sK);
            } else if (vWallA.w > 3.5 && vWallA.w < 4.5) {
              // galvanised steel (a steel guard rail): rolled smooth, only the zinc's faint ripple
              sSl = reliefAt(vUv, 2.9, 0.0, 0.0012, sU0, sU1).xy * 0.5;
            } else {
              // render (walls, gables, parapets, soffits, compound walls): a coarse sand finish (grains of 3 to 7 mm
              // in its skin), the trowel's broad waves (the same pattern turned and seen large), its hollows darker
              // (the grain only where a pixel is under 15 mm: farther it is flat in its mipmaps anyway)
              vec4 r1 = reliefAt(vec2(vUv.y, -vUv.x) + 3.7, 3.3, 0.0, 0.014, vec2(sU0.y, -sU0.x), vec2(sU1.y, -sU1.x));
              sSl = vec2(-r1.y, r1.x);
              if (sPx < 0.015) {
                vec4 r0 = reliefAt(vUv, 1.15, 0.0, 0.003, sU0, sU1);
                sSl += r0.xy;
                diffuseColor.rgb *= 1.0 - 0.14 * (0.5 - r0.z) * sK;
              }
            }
            normal = normalize(normal - sK * (sSl.x * sT + sSl.y * sB));
          }
          if (roofCls < 0.5 && trim < 0.5 && (cls < 2.5 || cls > 3.5) && sDist < uFacade.y * 1.8 && (vWallA.w < 3.5 || vWallA.w > 4.5) && fConc < 0.5) {
            // weathering on the walls, out to 1.8 times the relief's range (one fetch: surfaces.ts layer 2): mould
            // and rain streaks running down, repainted patches, and on rendered blockwork the blocks' joints
            // ghosting through the render (450 x 200 mm, every other building)
            float wk = (1.0 - smoothstep(uFacade.y * 1.2, uFacade.y * 1.8, sDist)) * (1.0 - fGlass) * (1.0 - fOpen);
            vec2 wS = vec2(0.25, 0.125);
            vec4 we = textureGrad(uRelief, vec3(vUv * wS + vec2(vStyle.w * 0.37, vStyle.w * 0.71), 2.0), sU0 * wS, sU1 * wS);
            diffuseColor.rgb *= (1.0 - 0.2 * we.r * wk) * (1.0 + 0.1 * (we.g - 0.5) * wk);
            if (cls < 0.5 || cls > 9.5) {
              float cy = vUv.y / 0.2, cx = vUv.x / 0.45 + 0.5 * mod(floor(cy), 2.0);
              float jd = min(min(fract(cy), 1.0 - fract(cy)) * 0.2, min(fract(cx), 1.0 - fract(cx)) * 0.45);
              diffuseColor.rgb *= 1.0 - 0.035 * (1.0 - smoothstep(0.0, 0.006 + sPx, jd)) * step(0.5, fract(vStyle.w * 0.731)) * (1.0 - smoothstep(0.004, 0.02, sPx)) * wk;
            }
          }
          #endif
          #if FACADE_GLASS > 0
          if (fGlass > 0.004 && uFacade.x > 0.0) {
            // the glass: homes' float glass (some tinted, some mirrored), offices' tinted and coated; F0 tinted, the
            // diffuse term zero (metalness 1) and what is behind it emitted through it (1 - Fresnel, its tint)
            vec3 gNW = normalize((vec4(sN, 0.0) * viewMatrix).xyz), gTW = normalize((vec4(sT, 0.0) * viewMatrix).xyz);
            vec3 gDirW = normalize(vHazeW - cameraPosition);
            float gCosv = clamp(dot(-gDirW, gNW), 0.0, 1.0);
            float gB = fract(fKind.z * 13.7), gB2 = fract(fKind.z * 41.3);
            vec3 gTint; float gF0;
            if (fKind.x > 0.5) {
              gTint = gB < 0.3 ? vec3(0.55, 0.78, 0.8) : gB < 0.55 ? vec3(0.72, 0.6, 0.45) : gB < 0.8 ? vec3(0.6, 0.7, 0.82) : vec3(0.6, 0.8, 0.62);
              gF0 = mix(0.12, 0.34, gB2);
            } else {
              gTint = gB < 0.55 ? vec3(0.93, 0.97, 0.96) : gB < 0.75 ? vec3(0.45, 0.36, 0.26) : gB < 0.88 ? vec3(0.32, 0.45, 0.36) : vec3(0.7, 0.66, 0.6);
              gF0 = gB < 0.55 ? 0.045 : gB < 0.88 ? 0.07 : 0.24;
            }
            #if OPENINGS > 0
            if (fKind.w > 0.5) opTint(fKind.w - 1.0, gTint, gF0);         // (the building's own glass, Quality.openings)
            #endif
            vec3 gF0c = gF0 * mix(vec3(1.0), gTint, 0.5);
            float gFv = gF0 + (1.0 - gF0) * pow(1.0 - gCosv, 5.0);
            // each pane a little out of true (reflections break up pane by pane); louvre blades tipped open, their
            // lower edges a dark line
            float gWw = max(fWin.y - fWin.x, 0.3);
            vec2 gPane = fKind.x > 0.5 ? vec2(floor(fRoomP.x / 1.5), fRoom.w * 31.0) : vec2(floor((fRoomP.x - fWin.x) / (gWw * 0.5)), fRoom.w * 31.0);
            vec2 gTilt = (vec2(bhash(gPane.x, gPane.y), bhash(gPane.y, gPane.x + 3.0)) - 0.5) * 0.024;
            float gEdge = 0.0;
            if (fKind.y > 0.5) {
              float gPitch = fKind.w > 0.5 ? 0.135 : 0.085;                  // (the openings' louvres: 152 mm blades at 135)
              float bl = (fRoomP.y - fWin.z) / gPitch, lv = 1.0 - smoothstep(0.006, 0.02, sPx);
              gTilt.y += 0.32 * lv;
              gEdge = (1.0 - smoothstep(0.0, 0.12 + sPx / gPitch, fract(bl))) * lv;
            }
            vec3 gIn;
            #if FACADE_GLASS > 1
            gIn = uNight > 0.5 ? mix(vec3(0.004), vec3(1.0, 0.68, 0.34) * 1.75, fLit) : vec3(0.018, 0.02, 0.022);
            float gFar = smoothstep(0.03, 0.11, sPx);
            if (gFar < 1.0) {
              vec3 gD = vec3(dot(gDirW, gTW), gDirW.y, dot(gDirW, gNW));
              // (obscure glass shows no room: a soft light through it)
              if (fKind.w > 6.5) gIn = mix(vec3(0.06, 0.062, 0.06) * (1.0 - uNight) + vec3(1.0, 0.68, 0.34) * 0.5 * fLit * uNight, gIn, gFar);
              else gIn = mix(m5Room(fRoomP, gD, fRoom, fWin, fKind, uNight, fLit), gIn, gFar);
            }
            #else
            gIn = vec3(0.018, 0.02, 0.022) * (1.0 - uNight) + 0.004 * uNight;
            #endif
            gIn *= 1.0 - 0.8 * gEdge;
            diffuseColor.rgb = mix(diffuseColor.rgb, gF0c * (1.0 - 0.6 * gEdge), fGlass);
            metalnessFactor = mix(metalnessFactor, 1.0, fGlass);
            roughnessFactor = mix(roughnessFactor, 0.03 + 0.03 * bhash(gPane.y, 9.0) + 0.3 * gEdge, fGlass);
            normal = normalize(normal + fGlass * (gTilt.x * sT + gTilt.y * sB));
            totalEmissiveRadiance += gIn * (1.0 - gFv) * gTint * fGlass;
            fRefl = clamp((gF0 - 0.045) / 0.3, 0.0, 1.0);
          }
          #endif
          #if SHOP_ROOM > 0
          if (fShop > 0.003) {
            // the shop's inside: the ray into its room (shopStock.ts), its kind the building's or, none set, the bay's own
            vec3 hN = normalize((vec4(sN, 0.0) * viewMatrix).xyz), hT = normalize((vec4(sT, 0.0) * viewMatrix).xyz);
            vec3 hE = vHazeW - cameraPosition; float hD = length(hE); hE /= hD;
            vec3 hV = vec3(dot(hE, hT), hE.y, dot(hE, hN)), hS = vec3(dot(uShopSunDir, hT), uShopSunDir.y, dot(uShopSunDir, hN));
            vec4 hR = opTex(15);
            // (src/gen/openings.ts shopSells, the same sum: the goods outside the door are this kind's)
            float hK = mod(hR.z * 97.0 + fShopB.y * 61.0, 256.0);
            hK = hR.x > 0.5 ? hR.x - 1.0 : hK < 101.5 ? 0.0 : hK < 137.5 ? 1.0 : hK < 168.5 ? 2.0 : hK < 214.5 ? 3.0 : hK < 240.5 ? 4.0 : 5.0;
            vec3 hC = shopRoom(fShopP, hV, vec4(0.275, fShopB.x - 0.275, 0.04, 2.45), vec3(fShopB.x, 3.1, max(hR.w * 0.1, 1.6)),
              vec4(hK, hR.y / 255.0, fShopB.y * 7.0 + hR.z, fShopB.z), hS, step(0.0, hS.z), uNight, hD, sPx);
            diffuseColor.rgb *= 1.0 - fShop;
            roughnessFactor = mix(roughnessFactor, 1.0, fShop);
            totalEmissiveRadiance += hC * fShop;
          }
          #endif
          #else
          vec2 tG0 = dFdx(vUv), tG1 = dFdy(vUv);
          vec2 cellF = vec2(mod(vUv.x, 5000.0), vUv.y) / vec2(${BAY.toFixed(2)}, ${FLOOR.toFixed(2)});
          vec2 cell = fract(cellF), cellId = floor(cellF);
          vec2 aa = fwidth(cellF) * 1.2;
          float win = smoothstep(.2 - aa.x, .2 + aa.x, cell.x) * (1. - smoothstep(.8 - aa.x, .8 + aa.x, cell.x))
                    * smoothstep(.32 - aa.y, .32 + aa.y, cell.y) * (1. - smoothstep(.82 - aa.y, .82 + aa.y, cell.y));
          float wall = (1.0 - isRoof) * step(0.6, vUv.y) * (1.0 - noWin);
          float tiny = smoothstep(0.3, 0.55, max(aa.x, aa.y) / 1.2);
          win *= wall * (1.0 - tiny);
          diffuseColor.rgb *= mix(mix(0.58, 1.0, smoothstep(0.0, 5.0, vUv.y)), 1.0, max(isRoof, step(vUv.y, -0.5)));
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.045, 0.06, 0.075), win * 0.85 + wall * tiny * 0.25);
          roughnessFactor = mix(roughnessFactor, 0.14, win);
          float seed = hash12(cellId + vColor.rg * 131.0);
          vec3 warm = mix(vec3(1.0, 0.68, 0.34), vec3(0.78, 0.86, 1.0), step(0.9, seed));
          totalEmissiveRadiance += uNight * (win * step(0.62, seed) * warm * 1.6 + wall * tiny * vec3(1.0, 0.72, 0.42) * 0.16);
          if (vUv.y < -1000.0) {
            ${THATCH_PLAIN_BODY}
          }
          #endif
        }`);
  };
  return m;
}

export interface TerrainOptions {
  /** road texture arrays and floating origin (src/render/roadMaterial.ts): close-range ground detail */
  road?: RoadUniforms;
  /** paved road coverage mask (detail domain only): roads are painted beyond the road-mesh radius */
  roadMask?: { value: THREE.Texture | null };
  /** road-mesh radius around the camera (m); 0 = painted roads everywhere */
  roadNear?: { value: number };
}

export function createTerrainMaterial(shared: SharedUniforms, map: THREE.Texture | null, night: THREE.Texture | null, o: TerrainOptions = {}): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    color: map ? 0xffffff : 0xa8805e, map, roughness: 0.97, metalness: 0,
    emissive: 0xffffff, emissiveMap: night, emissiveIntensity: 0,
  });
  const detail = !!o.road, masked = !!o.roadMask;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uNight = shared.uNight;
    sh.uniforms.uHaze = shared.uHaze;
    if (o.road) Object.assign(sh.uniforms, { uAlbedo: o.road.uAlbedo, uNormal: o.road.uNormal, uTex: o.road.uTex, uOrigin: o.road.uOrigin, uOff: o.road.uOff, uTile: o.road.uTile });
    if (o.roadMask) Object.assign(sh.uniforms, { uRoadMask: o.roadMask, uRoadNear: o.roadNear ?? { value: 0 } });
    sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', /* glsl */ `
      #ifdef USE_EMISSIVEMAP
        totalEmissiveRadiance *= streetLit(diffuseColor.rgb, texture2D(emissiveMap, vEmissiveMapUv).rgb);
      #endif`);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec2 vGUv;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvWPos = (modelMatrix * vec4(transformed, 1.0)).xyz;\nvGUv = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', HAZE_FOG.replace(/vHazeW/g, 'vWPos'));
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec3 vWPos;
        varying vec2 vGUv;
        ${HAZE_PARS}
        vec3 streetLit(vec3 albedo, vec3 light) {
          float l = dot(light, vec3(0.2126, 0.7152, 0.0722));
          return mix(vec3(l), light, 0.7) * l * (albedo * 1.9 + 0.006);
        }
        ${masked ? 'uniform sampler2D uRoadMask; uniform float uRoadNear;' : ''}
        ${detail ? 'uniform sampler2DArray uAlbedo; uniform sampler2DArray uNormal; uniform float uTex; uniform vec3 uOrigin; uniform vec3 uOff[10]; uniform float uTile[10];' : ''}
        ${NOISE_GLSL}`)
      .replace('#include <map_fragment>', /* glsl */ `#include <map_fragment>
        float tdist = length(vWPos - cameraPosition);
        float nz = fbm(vWPos.xz * 0.045) * 0.6 + mix(fbm(vWPos.xz * 0.37), 0.5, smoothstep(250.0, 900.0, tdist)) * 0.4;
        diffuseColor.rgb *= 0.82 + 0.36 * nz;
        ${masked ? `{
          // paved roads from the mask, only where no road meshes are loaded
          float rm = texture2D(uRoadMask, vGUv).r;
          float dh = length(vWPos.xz - cameraPosition.xz);
          float far = uRoadNear > 0.0 ? smoothstep(uRoadNear * 0.86, uRoadNear * 0.98, dh) : 1.0;
          diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.052, 0.052, 0.056), rm * far);
        }` : ''}
        ${detail ? `
        // close range: the laterite scan's luminance and bumps over the painted colour (M3 replaces this with splatting)
        float gd = (1.0 - smoothstep(70.0, 260.0, length(vWPos - cameraPosition))) * uTex;
        vec3 gRel = vWPos - uOrigin;
        vec2 guv = vec2(gRel.x, -gRel.z) / uTile[6] + uOff[6].xz;
        if (gd > 0.0) {
          vec3 g1 = texture(uAlbedo, vec3(guv, 6.0)).rgb, g2 = texture(uAlbedo, vec3(guv * 0.37 + 0.31, 7.0)).rgb;
          vec3 gm1 = textureLod(uAlbedo, vec3(0.5, 0.5, 6.0), 12.0).rgb, gm2 = textureLod(uAlbedo, vec3(0.5, 0.5, 7.0), 12.0).rgb;
          float l1 = dot(g1, vec3(0.2126, 0.7152, 0.0722)) / max(1e-3, dot(gm1, vec3(0.2126, 0.7152, 0.0722)));
          float l2 = dot(g2, vec3(0.2126, 0.7152, 0.0722)) / max(1e-3, dot(gm2, vec3(0.2126, 0.7152, 0.0722)));
          diffuseColor.rgb *= mix(1.0, clamp(mix(l1, l2, 0.35), 0.45, 1.7), gd * 0.8);
        }` : ''}`);
    if (detail) {
      sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', /* glsl */ `#include <normal_fragment_maps>
        if (gd > 0.0) {
          vec3 tn = vec3(texture(uNormal, vec3(guv, 6.0)).xy * 2.0 - 1.0, 0.0);      // (blue is the scan's height)
          tn.z = sqrt(max(0.04, 1.0 - dot(tn.xy, tn.xy)));
          vec3 nW = normalize((vec4(normal, 0.0) * viewMatrix).xyz);
          vec3 T = normalize(vec3(1.0, 0.0, 0.0) - nW * nW.x), B = cross(nW, T);
          vec3 nP = normalize(T * tn.x * gd + B * tn.y * gd + nW * mix(1.0, max(tn.z, 0.2), gd));
          normal = normalize((viewMatrix * vec4(nP, 0.0)).xyz);
        }`);
    }
  };
  m.customProgramCacheKey = () => `terrain-${detail ? 1 : 0}${masked ? 1 : 0}`;
  return m;
}

export function groundTexture(img: ImageBitmap, renderer: THREE.WebGLRenderer, srgb = true): THREE.Texture {
  const t = new THREE.Texture(img);
  t.flipY = false;                       // ImageBitmap rows are north-first; terrain UVs use v = (ymax - y) / height
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = renderer.capabilities.getMaxAnisotropy();
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true;
  return t;
}
