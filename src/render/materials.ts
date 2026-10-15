// M0 materials, ported from the reference viewer: procedural window shader on metre-space facade UVs, flat-shaded
// vertex-coloured buildings, painted-ground terrain with fbm micro-variation. All GLSL lives in src/render/ so a WebGPU
// port (TSL) only touches this folder (docs/ARCHITECTURE.md §8.9).
import * as THREE from 'three';
import { SHOP_COLOURS } from '../core/shopColours';
import type { RoadUniforms } from './roadMaterial';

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
   *  grass blades' radius (m; 0 = none: src/render/grass.ts), - */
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
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', '#include <common>\nuniform float uWet;')
    .replace('#include <lights_physical_fragment>', `if (uWet > 0.0) {
        float wUp = clamp(dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), 0.0, 1.0), w = uWet * mix(0.35, 1.0, wUp);
        diffuseColor.rgb *= 1.0 - 0.34 * w;
        roughnessFactor = mix(roughnessFactor, 0.09, 0.85 * w * wUp);
      }
      #include <lights_physical_fragment>`);
}

/** Replaces three's fog on ground-level surfaces: haze grows with distance, never quite hides distant terrain. */
export const HAZE_FOG = /* glsl */ `
  #ifdef USE_FOG
    {
      float hzd = length(vHazeW - cameraPosition);
      float hz = 1.0 - exp(-pow(hzd / uHaze, 1.3));
      gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, clamp(hz, 0.0, 0.9));
    }
  #endif`;
export const HAZE_PARS = /* glsl */ `uniform float uHaze;`;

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
    return (g.x < 0.0 || g.y < 0.0 || g.x > 1.0 || g.y > 1.0) ? vec3(0.0) : l;
  }
  // surfaces reflect the street lighting by their albedo, plus a faint haze so black asphalt is not a void
  // falls off faster than the painted glow (pools under the lamps), keeps its hue, a little whiter than sodium
  vec3 streetLit(vec3 albedo, vec3 light) {
    float l = dot(light, vec3(0.2126, 0.7152, 0.0722));
    return mix(vec3(l), light, 0.7) * l * (albedo * 1.9 + 0.006);
  }`;

export function streetLightUniforms(shared: SharedUniforms): Record<string, { value: unknown }> {
  return { uNightTex: shared.uNightTex, uGroundRect: shared.uGroundRect, uNightWin: shared.uNightWin, uNightSize: shared.uNightSize };
}

const NOISE_GLSL = /* glsl */ `
  float vhash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(vhash(i), vhash(i + vec2(1,0)), u.x), mix(vhash(i + vec2(0,1)), vhash(i + vec2(1,1)), u.x), u.y); }
  float fbm(vec2 p){ float s = 0.0, a = 0.5; for (int k = 0; k < 4; k++){ s += a * vnoise(p); p *= 2.07; a *= 0.5; } return s; }`;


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
  void facade(inout vec3 alb, inout float rough, inout vec3 emis, vec2 uv, float px, float cls, float typ, float nowin, vec4 sty, vec4 wl, float night) {
    float L = wl.x * 0.25, ec = wl.y, hs = wl.z / 255.0, sd = sty.w / 255.0, nfl = max(sty.z, 1.0);
    float u = uv.x, v = uv.y;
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
    bool isShop = open && fi < 0.5 && frontWall > 0.5 && shop;
    float win = 0.0, frame = 0.0, glassK = 0.0;
    vec3 glass = vec3(0.0);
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
      float closed = step(0.45, bhash(floor(hs * 50.0), 7.0));
      vec3 shutter = vec3(0.42, 0.43, 0.44) * (0.92 + 0.10 * sin(yf * 90.0) * (1.0 - lod));
      vec3 inside = vec3(0.045, 0.04, 0.04) + 0.05 * smoothstep(1.0, 2.2, yf);
      alb = mix(alb, mix(inside, shutter, closed), win);
      rough = mix(rough, mix(0.2, 0.45, closed), win);
      // sign band above the opening
      float sg = (1.0 - smoothstep(-aa, aa, max(abs(xb - 0.5 * bw) - 0.5 * bw + 0.1, max(2.55 - yf, yf - 3.15))));
      vec3 sc = signColour(mod(floor(wl.z + 0.5) * 5.0 + bi * 3.0 + floor(sty.w + 0.5), ${SHOP_COLOURS.length}.0));   // = shopColourIndex() in shopColours.ts
      // lettering: a few dark blocks along the board, only where a pixel is smaller than a letter
      float word = step(0.42, bhash(floor(xb / 0.32) + bi * 13.0, floor(hs * 20.0))) * step(abs(yf - 2.85), 0.17) * step(0.35, xb) * step(xb, bw - 0.35);
      alb = mix(alb, sc * (1.0 - 0.55 * word * (1.0 - lod)), sg);
      glassK = 0.0;
    } else if (open) {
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
    }
    // finishes
    float dado = 1.0 - smoothstep(0.8, 0.95, v);
    if (!tower) alb = mix(alb, mix(alb * 0.62, vec3(lum0 * 0.52), 0.45), dado * (cls > 0.5 && cls < 1.5 ? 0.3 : 0.8) * (1.0 - win));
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
    float dust = (1.0 - smoothstep(0.0, 0.9, v + (vnoise(vec2(u * 2.5, 0.5)) - 0.5) * 0.6)) * 0.42;
    alb = mix(alb, alb * vec3(1.06, 0.78, 0.58) * 0.92, dust * (1.0 - win));
    float mot = 0.93 + 0.14 * vnoise(vec2(u * 0.9, v * 1.1) + sd * 40.0);
    alb *= mix(mot, 1.0, lod * 0.7);
    // night: a share of the openings is lit
    float lit = step(0.6, bhash(bi + floor(sd * 255.0), fi + hs * 13.0)) * glassK;
    emis += night * lit * mix(vec3(1.0, 0.68, 0.34), vec3(0.78, 0.86, 1.0), step(0.9, bhash(bi, fi + 3.0))) * 1.6;
  }
`;

/** `m5`: the M5 shells' shader (roofs, class-driven walls; Quality.m5) or the M0 one */
export function createBuildingMaterial(shared: SharedUniforms, m5: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 0.9, metalness: 0 });
  m.defines = { USE_UV: '' };
  if (m5) (m.defines as Record<string, string>).M5 = '';
  m.customProgramCacheKey = () => (m5 ? 'building-m5' : 'building-m0');
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, { uNight: shared.uNight, uHaze: shared.uHaze, uFadeR: shared.uFadeR });
    wetPatch(sh, shared);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vHazeW;\n#ifdef M5\nattribute vec4 aStyle;\nattribute vec4 aWall;\nvarying vec4 vStyle;\nvarying vec4 vWallA;\n#endif')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvHazeW = (modelMatrix * vec4(transformed, 1.0)).xyz;\n#ifdef M5\nvStyle = aStyle;\nvWallA = aWall;\n#endif');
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
        }`)
      .replace('#include <common>', /* glsl */ `#include <common>
        varying vec3 vHazeW;
        ${HAZE_PARS}
        uniform float uFadeR;
        uniform float uNight;
        float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
        #ifdef M5
        varying vec4 vStyle;
        varying vec4 vWallA;
        ${NOISE_GLSL}
        ${FACADE_GLSL}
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
          isRoof = max(roofCls, step(4.5, cls) * step(cls, 5.5) * isRoof);      // parapet caps count as roof, parapet faces as wall
          noWin = max(noWin, max(step(2.5, cls) * step(cls, 3.5), max(step(3.5, cls), 0.0)));   // metal, gables, parapets, roofs, undersides
          noWin = max(noWin, step(6.5, typ) * step(typ, 10.5) + step(20.5, typ) * step(typ, 23.5));   // kiosks, huts, sheds, warehouses, fuel canopies, carports, construction
          noWin = min(noWin, 1.0);
          float pxm = max(max(fwidth(vUv.x), fwidth(vUv.y)), 1e-4);
          if (roofCls < 0.5) {
            facade(diffuseColor.rgb, roughnessFactor, totalEmissiveRadiance, vUv, pxm, cls, typ, noWin, vStyle, vWallA, uNight);
          }
          if (roofCls > 0.5) {
            // roof surfaces: uv = (metres along the eave, metres up the slope); flat roofs use world metres
            vec2 rs = vUv;
            float seedR = vStyle.w / 255.0;
            float fw = max(fwidth(rs.x), 1e-4);                 // metres per pixel
            if (cls < 6.5) {
              // corrugated sheet: sheets ~0.85 m wide and ~2.4 m long laid with a stagger, ribs every 7.6 cm
              float sheet = floor(rs.x / 0.85);
              float lap = floor(rs.y / 2.4 + hash12(vec2(sheet, seedR * 91.0)) * 0.9);
              float hs = hash12(vec2(sheet + seedR * 57.3, lap));
              diffuseColor.rgb *= 0.84 + 0.30 * hs;
              float rib = 0.5 + 0.5 * cos(rs.x * 82.7);
              diffuseColor.rgb *= 1.0 - 0.16 * rib * (1.0 - smoothstep(0.012, 0.05, fw));
              float fsm = smoothstep(0.012, 0.05, fw);
              float blot = fbm(rs * vec2(0.55, 0.42) + seedR * 40.0);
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
          #else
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
        ${detail ? 'uniform sampler2DArray uAlbedo; uniform sampler2DArray uNormal; uniform float uTex; uniform vec3 uOrigin; uniform vec3 uOff[9]; uniform float uTile[9];' : ''}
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
          vec3 tn = texture(uNormal, vec3(guv, 6.0)).xyz * 2.0 - 1.0;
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
