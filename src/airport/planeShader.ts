// The plane's programs (src/airport/plane.ts). In its own metres: x to its left, y up, aft = -z.
//   shell    the outside: one sheet for how light the paint is and where the openings are (tools/airport/planehull.py), the airline's picture laid on from the side. Near enough
//            to see in, the windows, the flight deck's panes and the open door are cut out of it; farther off the glass is drawn on it, dark and polished. One texture read more
//            than a plain painted thing, and the panes' outlines on its nose alone.
//   glass    the same corners again, only where the panes are: a thin sheen. Drawn with the inside and never else.
//   liner    the same corners from behind, the flight deck's walls.
//   inside   the cabin, the seats, the flight deck: its light was worked out once for each corner (the lamps' and the sky's apart), so no lamp or shadow is asked for; the sun
//            through the windows is worked out by the pixel on the sunny side. No texture but one small sheet of signs; grain by the metre, gone before it is finer than a pixel.
//   thing    the gear, the fans, the stairs: plain paint in the scene's own light.
import * as THREE from 'three';
import { wearNoiseTexture } from '../render/wearNoise';
import { LONG, TALL } from './livery';

export const PLANE_WINDOWS = [5.769, 6.446, 7.158, 7.905, 8.738, 9.589, 10.388, 11.221, 12.054, 12.870, 13.704, 14.502, 15.180, 15.978, 17.228, 18.287, 19.121, 19.989, 20.770, 21.603, 22.454, 23.235, 23.982, 24.694];
/** the window nearest to a place along the cabin (4 to 26 m aft): its middle; one texel each 4 cm */
function nearest(): THREE.DataTexture {
  const n = 512, d = new Float32Array(n);
  for (let i = 0; i < n; i++) { const y = 4 + ((i + 0.5) / n) * 22; let b = 0; for (let k = 1; k < 24; k++) if (Math.abs(PLANE_WINDOWS[k] - y) < Math.abs(PLANE_WINDOWS[b] - y)) b = k; d[i] = PLANE_WINDOWS[b]; }
  const t = new THREE.DataTexture(d, n, 1, THREE.RedFormat, THREE.FloatType); t.needsUpdate = true; return t;
}
export interface PlaneUniforms {
  /** what a plane has of its own */
  uArt: { value: THREE.Texture | null }; uPics: { value: THREE.Texture | null }; uEngine: { value: THREE.Color }; uCloth: { value: THREE.Color }; /** 0 the glass is painted on, 1 it is open to the inside */ uSee: { value: number }; uDoor: { value: number };
  /** how its lamps burn; the sky's light now; the sun's, and its way in the plane's own axes */
  uLamp: { value: THREE.Color }; uSkyL: { value: THREE.Color }; uSunL: { value: THREE.Color }; uSunD: { value: THREE.Vector3 };
}
export interface SheetUniforms { uSheet: { value: THREE.Texture }; uNoise: { value: THREE.Texture }; uNear: { value: THREE.Texture }; uTops: { value: THREE.Vector2 } }
export const sheetUniforms = (sheet: THREE.Texture, tops: [number, number]): SheetUniforms => ({ uSheet: { value: sheet }, uNoise: { value: wearNoiseTexture() }, uNear: { value: nearest() }, uTops: { value: new THREE.Vector2(...tops) } });

const OPEN = /* glsl */ `
uniform sampler2D uSheet; uniform sampler2D uArt; uniform float uSee; uniform float uDoor; uniform vec3 uEngine; uniform sampler2D uNoise;
varying vec3 vP; varying vec2 vSu; varying float vPart; varying vec3 vPn;
float plSide(vec2 p, vec2 a, vec2 b) { vec2 e = b - a; return ((p.x - a.x) * e.y - (p.y - a.y) * e.x) / length(e); }
// how far inside a pane of four corners (m; below 0 outside), its corners rounded by r
float plPane(vec2 p, vec2 a, vec2 b, vec2 c, vec2 d, float r) { vec4 s = vec4(plSide(p, a, b), plSide(p, b, c), plSide(p, c, d), plSide(p, d, a)) + r; vec4 o = max(s, 0.0); float k = max(max(s.x, s.y), max(s.z, s.w)); return k > 0.0 ? r - length(vec2(max(o.x, o.z), max(o.y, o.w))) : r - k; }
float plGlass(vec3 sh) {
  if (vPart > 0.5) return -1.0;
  float aft = -vP.z; if (aft < 3.6) { float x = abs(vP.x); return max(aft < 2.6 ? plPane(vec2(x, vP.y), vec2(0.035, 3.17), vec2(0.80, 3.17), vec2(0.59, 3.66), vec2(0.035, 3.65), 0.045) : -1.0, x > 0.6 ? plPane(vec2(aft, vP.y), vec2(1.99, 3.17), vec2(3.265, 3.17), vec2(3.285, 3.667), vec2(2.55, 3.667), 0.055) : -1.0); }
  return (sh.g - 0.5) * 0.19;
}
bool plShut(float aft) { return aft > 5.0 && aft < 6.05 || aft > 24.3; }
`;
const common = (s: THREE.WebGLProgramParametersWithUniforms, u: object): void => {
  Object.assign(s.uniforms, u);
  s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aSu; attribute float aPart; varying vec3 vP; varying vec2 vSu; varying float vPart; varying vec3 vPn;')
    .replace('#include <begin_vertex>', '#include <begin_vertex>\nvP = position; vSu = aSu; vPart = floor(aPart * 127.0 + 0.5); vPn = normal;');
};
export function shellMaterial(u: PlaneUniforms, sh: SheetUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.3, metalness: 0 });
  m.onBeforeCompile = (s) => {
    common(s, { uSheet: sh.uSheet, uNoise: sh.uNoise, uArt: u.uArt, uSee: u.uSee, uDoor: u.uDoor, uEngine: u.uEngine, uLamp: u.uLamp });
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uLamp;${OPEN}`).replace('#include <color_fragment>', /* glsl */ `
      vec3 sheet = texture2D(uSheet, vSu).rgb; float plR = 0.28, plM = 0.0; vec3 plE = vec3(0.0); float aft = -vP.z, lum = sheet.r * sheet.r;
      float glass = plGlass(sheet), fw = max(length(fwidth(vP)), 1e-4), pane = clamp(glass / fw + 0.5, 0.0, 1.0); bool shut = plShut(aft);
      if (uSee > 0.5 && ((glass > 0.0 && !shut) || (uDoor > 0.5 && vPart < 0.5 && vP.x > 0.6 && aft < 5.6 && aft > 4.0 && sheet.b > 0.5))) discard;
      vec3 c = vec3(lum);
      if (vPart < 1.5) { vec3 art = texture2D(uArt, vec2(aft / ${LONG.toFixed(1)}, (1.0 - clamp(vP.y / ${TALL.toFixed(1)}, 0.0, 1.0)) * 0.5 + (vP.x < 0.0 && !(vPart > 0.5 && abs(vPn.x) < 0.3) ? 0.5 : 0.0))).rgb; float bare = vPart < 0.5 ? smoothstep(33.2, 33.25, aft) : 0.0; c = mix(art * smoothstep(0.0, 0.85, lum + 0.06), vec3(lum * 0.9), bare); plM = bare * 0.7; plR = mix(0.26, 0.38, bare); }
      else if (vPart < 2.5) { float metal = smoothstep(0.62, 0.36, lum); c = mix(uEngine, vec3(0.62, 0.63, 0.65) * (0.45 + 0.9 * lum), metal); plM = metal * 0.85; plR = mix(0.24, 0.32, metal); }
      else { c = vec3(0.60, 0.615, 0.63) * mix(1.0, lum, 0.55); plR = 0.38; }
      // the lines where plates and hatches meet, rubbed-in grime along the way it flies, thicker underneath
      { vec4 n = textureLod(uNoise, vec2(aft * 0.031, vP.y * 0.42 + vP.x * 0.27), 0.0), n2 = textureLod(uNoise, vec2(aft * 0.19, vP.y * 1.7 + vP.x), 0.0); float under = smoothstep(0.1, -0.9, vPn.y); c *= 1.0 - (0.03 + 0.09 * under) * smoothstep(0.30, 0.9, n.r * 0.6 + n2.g * 0.4); plR += 0.07 * n2.b * (0.4 + under);
        if (vPart < 0.5 && aft > 3.7) { vec2 q = vec2(aft - 0.42, vP.y); float seam = abs(fract(q.x / 2.44) - 0.5) * 2.44, d = min(abs(1.22 - seam), min(abs(vP.y - 2.02), abs(vP.y - 4.12) + step(abs(vPn.y), 0.2) )); c *= 1.0 - 0.28 * clamp((0.004 + fw * 0.5 - d) / fw, 0.0, 1.0) * min(1.0, 0.008 / fw); } }
      // the ring round each pane, then the glass itself where one is not to see in
      if (glass > -0.05) { bool nose = aft < 3.6; float ring = clamp((glass + (nose ? 0.034 : 0.022)) / fw + 0.5, 0.0, 1.0); c = mix(c, nose ? vec3(0.055, 0.058, 0.062) : vec3(0.50, 0.51, 0.52), ring); plM = mix(plM, nose ? 0.0 : 0.8, ring); plR = mix(plR, 0.34, ring);
        float seal = clamp((glass + 0.006) / fw + 0.5, 0.0, 1.0); c = mix(c, vec3(0.012), seal); plM *= 1.0 - seal;
        c = mix(c, shut ? vec3(0.42, 0.41, 0.39) : vec3(0.010, 0.013, 0.016), pane); plR = mix(plR, 0.05, pane); if (!shut) plE = uLamp * vec3(1.0, 0.93, 0.80) * 0.06 * pane * (nose ? 0.12 : 1.0); }
      if (vPart < 0.5 && vP.x > 0.6 && aft > 4.0 && aft < 5.6) { float d = abs((sheet.b - 0.5) * 0.19); c *= 1.0 - 0.75 * clamp((0.006 + fw * 0.5 - d) / fw, 0.0, 1.0) * min(1.0, 0.012 / fw); }
      // (the open door from too far to see in by: the dark of the cabin, its lamps in it)
      if (uDoor > 0.5 && uSee < 0.5 && vPart < 0.5 && vP.x > 0.6 && aft < 5.6 && aft > 4.0) { float o = clamp((sheet.b - 0.5) * 0.19 / fw + 0.5, 0.0, 1.0); c = mix(c, vec3(0.16, 0.15, 0.135), o); plM *= 1.0 - o; plR = mix(plR, 0.9, o); plE = uLamp * vec3(0.10, 0.093, 0.08) * o; }
      diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = plR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = plM;').replace('#include <emissivemap_fragment>', 'totalEmissiveRadiance += plE;');
  };
  m.customProgramCacheKey = () => 'plane-shell'; return m;
}
export function glassMaterial(u: PlaneUniforms, sh: SheetUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ color: 0x0a0d0e, roughness: 0.04, metalness: 0, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  m.onBeforeCompile = (s) => {
    common(s, { uSheet: sh.uSheet, uNoise: sh.uNoise, uArt: u.uArt, uSee: u.uSee, uDoor: u.uDoor, uEngine: u.uEngine });
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${OPEN}`).replace('#include <color_fragment>', 'vec3 sheet = texture2D(uSheet, vSu).rgb; float glass = plGlass(sheet); if (glass < 0.0 || plShut(-vP.z)) discard;')
      .replace('#include <opaque_fragment>', '{ float e = 1.0 - abs(dot(normal, normalize(vViewPosition))); diffuseColor.a = clamp(0.10 + 0.75 * e * e * e * e * e + 0.05 * smoothstep(0.03, 0.0, glass), 0.0, 1.0); outgoingLight /= max(diffuseColor.a, 0.1) * 2.0; }\n#include <opaque_fragment>');
  };
  m.customProgramCacheKey = () => 'plane-glass'; return m;
}

/** the light inside: the corner's own two, the sun through what is open */
const INSIDE = /* glsl */ `
uniform vec3 uLamp; uniform vec3 uSkyL; uniform vec3 uSunL; uniform vec3 uSunD; uniform sampler2D uNear; uniform sampler2D uNoise; uniform float uDoor;
varying vec3 vP; varying vec3 vPn;
float plSun(vec3 p, vec3 n) {
  float k = dot(n, uSunD); if (k <= 0.0 || abs(uSunD.x) < 0.02) return 0.0;
  float s = sign(uSunD.x), t = (s * 1.33 - p.x) / uSunD.x; if (t < 0.02) return 0.0;
  vec3 h = p + uSunD * t; float aft = -h.z, w = 0.004 + 0.0047 * t;
  // (the seats stand in its way to the aisle's floor)
  if (s * p.x < 0.25 && aft > 6.3 && p.y + uSunD.y * ((s * 0.25 - p.x) / uSunD.x) < 2.96) return 0.0;
  if (aft < 3.7 || aft > 25.2 || h.y < 2.2 || h.y > 4.2) return 0.0;
  float c = texture2D(uNear, vec2((aft - 4.0) / 22.0, 0.5)).r; vec2 q = abs(vec2(aft - c, h.y - (s > 0.0 ? 3.222 : 3.313))) - vec2(0.075, 0.130);
  float d = length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.060, o = (c < 6.0 && c > 5.0) || c > 24.3 ? 0.0 : smoothstep(w, -w, d) * 0.72;
  if (s > 0.0 && uDoor > 0.5) o = max(o, smoothstep(w, -w, max(abs(aft - 4.786) - 0.52, max(2.30 - h.y, h.y - 4.05))));
  return k * o;
}`;
export function linerMaterial(u: PlaneUniforms, sh: SheetUniforms): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial({ side: THREE.BackSide });
  m.onBeforeCompile = (s) => {
    common(s, { uSheet: sh.uSheet, uNoise: sh.uNoise, uArt: u.uArt, uSee: u.uSee, uDoor: u.uDoor, uEngine: u.uEngine, uLamp: u.uLamp, uSkyL: u.uSkyL });
    s.vertexShader = s.vertexShader.replace('#include <begin_vertex>\n', '#include <begin_vertex>\n'); s.vertexShader = s.vertexShader.replace('#include <project_vertex>', 'transformed -= normal * 0.012 * step(-3.7, position.z); /* core: room 1 */\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nuniform vec3 uLamp; uniform vec3 uSkyL;${OPEN}`).replace('#include <color_fragment>', /* glsl */ `
      float aft = -vP.z; if (aft > 3.62 || vPart > 0.5) discard; float glass = plGlass(vec3(0.0)); if (glass > 0.0) discard;
      float fw = max(length(fwidth(vP)), 1e-4), ring = clamp((glass + 0.045) / fw + 0.5, 0.0, 1.0); vec3 c = mix(vP.y > 3.1 ? vec3(0.48, 0.45, 0.40) : vec3(0.20, 0.225, 0.26), vec3(0.13, 0.135, 0.145), ring);
      c *= 0.94 + 0.12 * textureLod(uNoise, vP.zy * 3.1 + vP.x, 0.0).r; float near = exp(min(glass, 0.0) * 2.2), up = 0.5 - 0.5 * vPn.y;
      diffuseColor.rgb = c * (uSkyL * (0.20 + 0.34 * near) * (0.55 + 0.45 * up) + uLamp * 0.10);`);
  };
  m.customProgramCacheKey = () => 'plane-liner'; return m;
}
/** the flight deck's own (flightDeck.ts): each part's hinge and way, how it stands (turned, its lamp, a hand on it), the screens' places in their picture; `uDeck`: the screens' light, the panels', the lamp overhead */
export interface DeckUniforms { uPart: { value: THREE.Vector4[] }; uStand: { value: THREE.Vector4[] }; uRect: { value: THREE.Vector4[] }; uShown: { value: THREE.Texture }; uWords: { value: THREE.Texture }; uDeck: { value: THREE.Vector4 } }
/** a place and its way, moved as its part stands; a part on another goes with that one too (two steps, never a loop) */
const MOVED = /* glsl */`attribute float aPart; uniform vec4 uPart[94]; uniform vec4 uStand[47]; uniform vec4 uRect[7]; varying vec3 vShow; flat varying vec2 vLamp;
  void dkOne(int k, inout vec3 p, inout vec3 n) { vec4 o = uPart[k * 2]; vec3 a = uPart[k * 2 + 1].xyz; float t = uStand[k].x; if (o.w > 0.5) { p += a * t; return; } float s = sin(t), c = cos(t); vec3 q = p - o.xyz; p = o.xyz + q * c + cross(a, q) * s + a * dot(a, q) * (1.0 - c); n = n * c + cross(a, n) * s + a * dot(a, n) * (1.0 - c); }
  void dkMove(inout vec3 p, inout vec3 n) { int k = int(aPart * 127.0 + 0.5); vLamp = k > 0 ? uStand[k].yz : vec2(0.0); if (k < 1) return; dkOne(k, p, n); int up = int(uPart[k * 2 + 1].w + 0.5); if (up > 0) dkOne(up, p, n); }`;
/** `sun`: the patches it throws through the windows are drawn; `copies`: seats, placed by the core's store; `deck`: the flight deck, its parts where they stand; `ink`: what is printed on it */
export function insideMaterial(u: PlaneUniforms, sh: SheetUniforms, sun: boolean, copies: boolean, inverse: { value: THREE.Matrix4 }, deck: DeckUniforms | null = null, ink = false): THREE.MeshBasicMaterial {
  const m = new THREE.MeshBasicMaterial(); if (ink) { m.transparent = true; m.depthWrite = false; }
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, { uLamp: u.uLamp, uSkyL: u.uSkyL, uSunL: u.uSunL, uSunD: u.uSunD, uNear: sh.uNear, uNoise: sh.uNoise, uDoor: u.uDoor, uPics: u.uPics, uCloth: u.uCloth, uTops: sh.uTops, uPlane: inverse }, deck ?? {});
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${deck ? MOVED : ''}\nattribute vec4 aTint; attribute vec2 aLit; uniform mat4 uPlane; uniform vec2 uTops; varying vec3 vP; varying vec3 vPn; varying vec3 vOwn; varying vec4 vTint; varying vec2 vLit; varying vec3 vEye;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        ${deck ? 'vec3 dkN = normal; dkMove(transformed, dkN); { int f = int(aTint.a * 255.0 + 0.5); vShow = vec3(0.0); if (f == 48) { vec4 r = uRect[int(aTint.b * 255.0 + 0.5)]; vShow = vec3(r.xy + aTint.rg * r.zw, 1.0); } else if (f == 47) vShow = vec3(aTint.r * 255.0 / 240.0, (192.0 + aTint.g * 255.0 / 9.0 * 32.0) / 1024.0, aTint.b * 255.0); }' : ''}
        vOwn = position; vTint = aTint; vLit = (0.035 + 0.92 * pow(aLit, vec2(1.35))) * uTops; ${copies ? 'mat4 plM = uPlane * modelMatrix * instanceMatrix; vP = (plM * vec4(position, 1.0)).xyz; vPn = normalize(mat3(plM) * normal);' : deck ? 'vP = transformed; vPn = dkN;' : 'vP = position; vPn = normal;'} vEye = (uPlane * vec4(cameraPosition, 1.0)).xyz;`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\n${INSIDE}\n${deck ? 'varying vec3 vShow; flat varying vec2 vLamp; uniform sampler2D uShown, uWords; uniform vec4 uDeck;' : ''}\nuniform sampler2D uPics; uniform vec3 uCloth; varying vec3 vOwn; varying vec4 vTint; varying vec2 vLit; varying vec3 vEye;
      vec4 plN(vec2 p) { return textureLod(uNoise, p, 0.0); }`).replace('#include <color_fragment>', /* glsl */ `
      int f = int(vTint.a * 255.0 + 0.5); vec3 n = normalize(vPn), way = normalize(vEye - vP), c = mix(vTint.rgb / 12.92, pow((vTint.rgb + 0.055) / 1.055, vec3(2.4)), step(0.04045, vTint.rgb)), e = vec3(0.0); float rough = 0.55, metal = 0.0, sheen = 0.0;
      vec3 a = abs(n); vec2 p = a.y > 0.7 ? vOwn.xz : a.x > a.z ? vOwn.zy : vOwn.xy; float px = max(length(dFdx(vOwn)), length(dFdy(vOwn))), fine = clamp(1.4 - px * 700.0, 0.0, 1.0), mid = clamp(1.4 - px * 90.0, 0.0, 1.0);
      if (f == 40) { c *= 0.99 + 0.02 * plN(p * 0.23).r; float g = plN(p * 9.0).g + plN(p * 17.0 + 0.3).b; c *= 1.0 + 0.025 * fine * (g - 1.0); rough = 0.46; float d = smoothstep(0.55, 0.85, plN(p * 0.17 + 0.4).a); c *= 1.0 - 0.04 * d; }
      else if (f == 25) { float g = plN(p * 6.0).r, h = abs(plN(p * 3.7 + 0.2).g - 0.5); c *= 0.90 + 0.20 * plN(p * 0.8).b; n = normalize(n + fine * 0.03 * (vec3(plN(p * 7.0).r, plN(p * 7.0 + 0.37).g, plN(p * 7.0 + 0.71).b) - 0.5)); c *= 1.0 - 0.18 * fine * smoothstep(0.03, 0.0, h) + 0.06 * fine * (g - 0.5); rough = 0.36 + 0.14 * plN(p * 1.7).a; }
      else if (f == 45) { float t = plN(p * 8.0).r * 0.5 + plN(p * 15.0 + 0.5).g * 0.5; c *= mix(1.0, 0.45 + 1.1 * t, max(fine, 0.35 * mid)); vec2 q = p / 0.07; vec2 i = floor(q); float dots = step(0.86, fract(sin(dot(mod(i, 97.0), vec2(12.99, 78.23))) * 437.5)) * smoothstep(0.30, 0.22, length(fract(q) - 0.5)); c = mix(c, uCloth * 0.55, dots * 0.45 * mid); c *= 0.86 + 0.24 * plN(vP.xz * 0.23).b; rough = 1.0; }
      else if (f == 44) { c *= uCloth; vec2 w = abs(fract(p / 0.0016) - 0.5); c *= 1.0 - 0.18 * fine * step(0.30, max(w.x, w.y)); c *= 0.96 + 0.08 * plN(p * 2.0).r; rough = 0.9; }
      else if (f == 6) { c *= 0.80 + 0.40 * mix(0.5, plN(p * 10.0).r, fine) ; c *= 0.92 + 0.16 * plN(p * 1.3).g; rough = 1.0; }
      else if (f == 46) { c *= 0.975 + 0.05 * plN(vec2(p.x * 9.0, p.y * 0.35)).r * mid + 0.02 * plN(p * 0.6).b; rough = 0.34; }
      else if (f == 41 || f == 42) { c = texture2D(uPics, vTint.rg * (2040.0 / 2048.0)).rgb; if (f == 42) { float l = max(c.r, max(c.g, c.b)); e = c * smoothstep(0.35, 0.9, l) * 0.9; c *= 0.6; } rough = 0.35; }
      else if (f == 5) { e = c * 1.6; c = vec3(0.0); } else if (f == 19) { e = c * 0.55; c *= 0.3; }
      else if (f == 14 || f == 3) { metal = 0.85; rough = 0.34 + 0.10 * plN(p * vec2(6.0, 0.4)).r; } else if (f == 31) { metal = 0.95; rough = 0.14; }
      else if (f == 15) { rough = 0.42; c *= 0.98 + 0.04 * plN(p * 1.9).r; } else if (f == 7) rough = 0.12; else if (f == 43) rough = 0.8;
      else if (f == 0) { c *= 0.93 + 0.12 * plN(p * 2.1).r + 0.06 * (plN(p * 11.0).g - 0.5) * fine; rough = 0.62; }
      ${deck ? /* glsl */`float glow = 0.0; if (f == 48) { e = texture2D(uShown, vShow.xy).rgb * uDeck.x * 1.5; c = vec3(0.012, 0.014, 0.016); rough = 0.16; } else if (f == 49) { e = c * 1.9 * vLamp.x; c *= 0.13; rough = 0.3; }
      else if (f == 47) { float a = texture2D(uWords, vShow.xy, -0.6).r; a = smoothstep(0.18, 0.62, a); if (a < 0.02) discard; diffuseColor.a = a; int k = int(vShow.z + 0.5); c = k == 3 ? vec3(0.02) : k == 1 ? mix(vec3(0.75), vec3(0.02), vLamp.x) : vec3(0.78, 0.79, 0.76); glow = k == 3 ? 0.0 : k == 1 ? 0.35 * (1.0 - vLamp.x) : 1.0; rough = 0.8; }` : ''}
      // scuffs low on the walls and on the floor, where feet and cases go
      { float low = smoothstep(2.62, 2.34, vP.y) * step(a.y, 0.6); c *= 1.0 - 0.22 * low * smoothstep(0.45, 0.8, plN(vec2(vP.z * 0.5, vP.y * 2.6)).r); }
      vec3 light = uLamp * vLit.x + uSkyL * vLit.y; light *= 1.0 + 0.7 * smoothstep(5.5, 5.3, -vP.z) * step(3.6, -vP.z); if (vP.z > -3.6) light = light * 1.9 + uSkyL * 0.115 * (0.72 + 0.28 * n.y) + uLamp * 0.03; ${sun ? 'light += uSunL * plSun(vP, vPn);' : ''}
      ${deck ? 'light += uLamp * (0.22 * uDeck.y * (0.6 + 0.4 * n.y) + 0.55 * uDeck.z * (0.35 + 0.65 * max(n.y, 0.0))); e += c * glow * 0.45 * uDeck.y + vec3(0.10, 0.13, 0.16) * vLamp.y * (f == 48 || f == 47 ? 0.0 : 1.0);' : ''}
      // what it mirrors: the lit strips along the ceiling, the windows' side, the room's own light
      vec3 r = reflect(-way, n); float dn = max(dot(n, way), 0.0), fr = pow(1.0 - dn, 5.0), g = 1.0 - rough; vec3 f0 = mix(vec3(0.04), c, metal), fre = f0 + (max(vec3(g), f0) - f0) * fr;
      float rise = smoothstep(0.04, 0.45, r.y); vec2 up = vP.xy + r.xy * ((4.08 - vP.y) / max(r.y, 0.05)); float wide = 0.05 + 0.75 * rough * rough, strip = r.y > 0.04 ? rise * exp(-pow((abs(up.x) - 0.51) / wide, 2.0)) * (0.045 / (0.045 + wide)) * 2.4 : 0.0;
      vec3 room = (uLamp * vLit.x + uSkyL * vLit.y) * (0.75 + 0.35 * r.y) + uLamp * strip * 1.5 * smoothstep(5.2, 6.2, -vP.z) + uSkyL * 0.5 * smoothstep(0.5, 1.0, abs(r.x)) * (1.0 - rough);
      diffuseColor.rgb = c * (1.0 - metal) * light + room * fre + e * uLamp;`);
  };
  m.customProgramCacheKey = () => `plane-inside-${sun ? 1 : 0}-${copies ? 1 : 0}-${deck ? 1 : 0}`; return m;
}
export function thingMaterial(sh: SheetUniforms): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial();
  m.onBeforeCompile = (s) => {
    s.uniforms.uNoise = sh.uNoise;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 aTint; varying vec3 vOwn; varying vec4 vTint;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvOwn = position; vTint = aTint;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uNoise; varying vec3 vOwn; varying vec4 vTint;').replace('#include <color_fragment>', /* glsl */ `
      int f = int(vTint.a * 255.0 + 0.5); vec3 c = mix(vTint.rgb / 12.92, pow((vTint.rgb + 0.055) / 1.055, vec3(2.4)), step(0.04045, vTint.rgb)); float plR = 0.45, plM = 0.0; vec4 q = textureLod(uNoise, vOwn.zy * 0.31 + vOwn.x * 0.2, 0.0), q2 = textureLod(uNoise, vOwn.xy * 0.13 + vOwn.z * 0.17, 0.0);
      if (f == 14 || f == 3) { plM = 0.8; plR = 0.36; } else if (f == 31) { plM = 0.95; plR = 0.13; } else if (f == 43) { plR = 0.88; c = mix(c, vec3(0.10, 0.09, 0.08), 0.35 * q2.r); } else if (f == 7) plR = 0.2; else if (f == 0) plR = 0.9;
      if (f != 31) { float dirt = smoothstep(0.4, 0.85, q.r * 0.6 + q2.g * 0.5); c *= 1.0 - 0.16 * dirt; plR += 0.12 * dirt; } diffuseColor.rgb = c;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = plR;').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = plM;');
  };
  m.customProgramCacheKey = () => 'plane-thing'; return m;
}
