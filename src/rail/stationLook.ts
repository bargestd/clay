// A station's finishes: the mall's own material (src/mall/material.ts: tiles, timber, metal, stone) with what a station has besides, and its baked light: how much sky, how much of its
// rooms' lamps and how much of its outdoor lamps each place gets (wasm/accra-train examples/station.rs). No pictures but its signs: every finish is worked out from where it is, so
// nothing repeats, and each line and grain fades by its width on the screen.
import * as THREE from 'three';
import { mallMaterial } from '../mall/material';
import { noShine } from '../mall/shine';
import type { SharedUniforms } from '../render/materials';

export const SIGNS = 26;
/** what every material of a station is told, the same boxes for all of them */
export interface StationTold { uStLight: { value: THREE.Texture | null }; uStSign: { value: THREE.Texture | null }; uStLive: { value: THREE.Texture | null }; uStCell: { value: Float32Array }; uStWay: { value: THREE.Matrix3 }; uMallAt: { value: THREE.Vector3 }; uNight: { value: number };
  /** its lamps: the rooms', the outdoor ones', how much the eye has opened indoors, 1 where the sun has no shadows of its own */ uStLamp: { value: THREE.Vector4 }; /** gates standing open, and refusing, as bits; and while something with lamps of its own is about, 1 */ uStGate: { value: THREE.Vector3 }; uMallLamps: { value: number } }
export const told = (shared: SharedUniforms): StationTold => ({ uStLight: { value: null }, uStSign: { value: null }, uStLive: { value: null }, uStCell: { value: new Float32Array(SIGNS * 4) }, uStWay: { value: new THREE.Matrix3() }, uMallAt: { value: new THREE.Vector3() }, uNight: shared.uNight, uStLamp: { value: new THREE.Vector4(1, 0, 1, 0) }, uStGate: { value: new THREE.Vector3(0, 0, 1) }, uMallLamps: { value: 1 } });

const PARS = /* glsl */`uniform vec4 uStLamp; uniform float uNight; varying vec3 vStL;`;
/** its light, laid on after three's own: `stL` sky, rooms, outdoor lamps */
const LIT = /* glsl */`{ vec3 l = stL * stL; float open = l.r * (1.0 + 1.1 * (1.0 - l.r) + 1.2 * uStLamp.z * (1.0 - smoothstep(0.1, 0.6, l.r))), day = 1.0 - uNight;
  if (uStLamp.w > 0.5) reflectedLight.directDiffuse *= smoothstep(0.35, 0.8, l.r), reflectedLight.directSpecular *= smoothstep(0.7, 0.97, l.r);
  reflectedLight.indirectDiffuse *= open; float room = l.g * uStLamp.x; room = 1.6 * room / (1.0 + 1.0 * room); vec3 lamp = room * vec3(1.0, 0.90, 0.76) + l.b * uStLamp.y * vec3(1.0, 0.85, 0.66);
  // (the sun on the floors and the ground outside, come back up: warm, and only where some sky is seen but not all of it)
  lamp += day * vec3(1.0, 0.91, 0.78) * 1.5 * l.r * (1.0 - l.r) * (1.0 + 0.7 * uStLamp.z);
  reflectedLight.indirectDiffuse += (diffuseColor.rgb * mix(1.0, 0.4, metalnessFactor)) * lamp;
  // (what a polished floor or a metal gives back of the lit room round it)
  float e = 1.0 - max(0.0, dot(normal, normalize(vViewPosition))), f = 0.04 + 0.96 * e * e * e * e * e; reflectedLight.indirectSpecular *= min(1.0, open * 1.3) * (uStLamp.w > 0.5 ? smoothstep(0.35, 0.8, l.r) : 1.0);
  reflectedLight.indirectSpecular += mix(vec3(f), diffuseColor.rgb * 0.7, metalnessFactor) * lamp * (1.0 - smoothstep(0.25, 0.7, roughnessFactor)) * 0.8; }`;
/** chrome in a room there is no picture of: its pale ceiling with the lamps' lines in it, the dark band of the walls and what stands against them, the floor; as bright as the room is lit */
const CHROME = /* glsl */`if (hMetal > 0.5) { vec3 r = inverseTransformDirection(reflect(-normalize(vViewPosition), normal), viewMatrix), q = stL * stL; float up = r.y, w = atan(r.x, r.z), lines = smoothstep(0.55, 0.75, up) * smoothstep(0.55, 0.9, sin((r.x / max(0.2, up)) * 7.0));
  vec3 k = mix(vec3(0.20, 0.17, 0.14), vec3(0.075, 0.077, 0.082), smoothstep(-0.35, -0.02, up)); k = mix(k, vec3(0.30, 0.31, 0.33) * (0.75 + 0.35 * sin(w * 3.0)), smoothstep(0.06, 0.24, up)); k = mix(k, vec3(0.52, 0.51, 0.49), smoothstep(0.38, 0.60, up)); k += lines * 0.9;
  reflectedLight.indirectSpecular = diffuseColor.rgb * k * 2.3 * (0.9 * q.g * uStLamp.x / (0.35 + q.g * uStLamp.x) + q.r * (1.0 - uNight) * 1.4 + q.b * uStLamp.y); reflectedLight.indirectDiffuse = vec3(0.0); diffuseColor.rgb = vec3(0.0); }`;
/** a thing's own light, one for the whole of it: the mall's furniture and goods (`aLight`: an instance's) */
export function lit(m: THREE.MeshStandardMaterial, t: StationTold, key: string): THREE.MeshStandardMaterial {
  const was = m.onBeforeCompile.bind(m), old = m.customProgramCacheKey.bind(m);
  m.onBeforeCompile = (s, r) => { was(s, r); Object.assign(s.uniforms, { uStLamp: t.uStLamp, uNight: t.uNight });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 aLight; varying vec3 vStL;').replace('#include <project_vertex>', '#include <project_vertex>\nvStL = aLight;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#define LL_BAKED\n#include <common>\n${PARS}`).replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\nvec3 stL = vStL;\n${LIT}\n${key === 'home' ? CHROME : ''}`);
    // (a thing of the mall's in metal: the mall mirrors its own shops in it, and here, on the presets without that, paints it grey)
    if (key === 'home') s.fragmentShader = s.fragmentShader.replace(/float metalnessFactor = hMetal \* 0\.2;/, 'float metalnessFactor = hMetal;'); };
  (m.defines ??= {}).LL_NONE = ''; m.customProgramCacheKey = () => `station-${key}-${old()}`; return m;
}

const GLSL = /* glsl */`uniform sampler2D uStLight, uStSign, uStLive; uniform vec4 uStCell[${SIGNS}]; uniform mat3 uStWay; uniform vec3 uStGate; varying vec2 vStUv; varying vec4 vStT;
vec4 stSign(vec3 t, bool live) { vec4 c = uStCell[clamp(int(t.z * 255.0 + 0.5), 0, ${SIGNS - 1})]; vec2 p = vec2(c.x + t.x * c.z, 1.0 - c.y - t.y * c.w); return live ? texture2D(uStLive, p) : texture2D(uStSign, p); }
// what a toilet's mirror shows: the room as a box (its floor, its ceiling with its lamps, its tiles, its cubicles), met where the eye's ray comes off the glass; k: 0 the accessible, 1 the women's, 2 the men's
vec3 stRoom(vec3 p, vec3 r, int k) { vec3 a = k == 0 ? vec3(14.07, 0.0, -12.13) : vec3(k == 1 ? 10.57 : 13.57, 0.0, -20.08), b = vec3(k == 1 ? 13.43 : 16.28, 2.9, k == 0 ? -6.72 : -13.87); r += vec3(1e-5); vec3 q = (mix(a, b, step(0.0, r)) - p) / r; float t = min(q.x, min(q.y, q.z)); vec3 h = p + r * t, c;
  if (t == q.y) { c = r.y > 0.0 ? vec3(0.80, 0.79, 0.76) : vec3(0.58, 0.52, 0.44) * (0.92 + 0.16 * mn(h.xz * 9.0)); if (r.y > 0.0) { vec2 l = k == 0 ? vec2(15.1, -9.4) : vec2(k == 1 ? 12.0 : 14.9, h.z < -16.8 ? -18.4 : -15.2), d = abs(h.xz - l); if (max(d.x, d.y) < 0.3) c = vec3(2.6, 2.5, 2.3); } }
  else { vec2 w = vec2(t == q.x ? h.z : h.x, h.y), g = abs(fract(w / vec2(0.6, 0.3)) - 0.5) * vec2(0.6, 0.3); c = vec3(0.80, 0.78, 0.72) * (max(g.x - 0.2975, g.y - 0.1475) > 0.0 ? 0.72 : 1.0); vec2 e = vec2(min(h.y, 2.9 - h.y), t == q.x ? min(h.z - a.z, b.z - h.z) : min(h.x - a.x, b.x - h.x)); c *= 0.72 + 0.28 * smoothstep(0.0, 0.5, min(e.x, e.y)); }
  if (k > 0 && r.x > 0.0) { float u = (b.x - 1.55 - p.x) / r.x; vec3 m = p + r * u; float y = -m.z - (k == 1 ? 17.2 : 18.16); if (u > 0.0 && u < t && y > 0.0 && m.y > 0.15 && m.y < 2.06) { float s = fract(y / 0.96) * 0.96; c = m.y > 2.03 ? vec3(0.45) : vec3(0.31, 0.135, 0.054) * (abs(s - 0.145) < 0.005 || abs(s - 0.815) < 0.005 ? 0.25 : 1.0) * (0.78 + 0.22 * m.y); } }
  return c; }
// a groove or a joint \`w\` wide every \`by\`: 1 in it, as sharp as the screen has it
float stJoint(float x, float by, float w) { float d = abs(fract(x / by) - 0.5) * by - by * 0.5 + w * 0.5, k = fwidth(x) + 1e-5; return clamp(d / k + 0.5, 0.0, 1.0) * min(1.0, w / k); }
// a chip of stone in a terrazzo: which, by its cell; 0 none
vec2 stChip(vec2 p, float s) { vec2 g = p / s, i = floor(g), f = g - i; float best = 9.0; vec2 it = i; for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(x, y); float h = mh(i + o), k = mh(i.yx + o.yx + 17.3); vec2 d = o + vec2(h, k) - f; float a = h * 6.28; d = mat2(cos(a), sin(a), -sin(a), cos(a)) * d; float l = max(abs(d.x) * (1.0 + k), abs(d.y) + 0.45 * abs(d.x)); if (l < best) { best = l; it = i + o; } } return vec2(best, mh(it + 5.1)); }
// the pierced block: 1 where it is open. Stepped lozenges and bars, as in a strip of kente, a block 0.42 m square, every other one turned
float stHole(vec2 p) { vec2 g = p / 0.42, i = floor(g), q = abs(fract(g) - 0.5); if (mod(i.x + i.y, 2.0) > 0.5) q = q.yx; float rim = max(q.x, q.y); vec2 z = floor(q * 14.0 + 0.5) / 14.0; float step1 = z.x + z.y; bool hole = (step1 < 0.17) || (step1 > 0.27 && step1 < 0.40 && rim < 0.43) || (q.x > 0.30 && q.y > 0.30 && rim < 0.43); return hole ? 1.0 : 0.0; }
`;
/** a mirror in a plain room: its walls, its floor, its ceiling with two rows of lamps, darker in its corners */
const ROOMS = (n: number): string => `uniform sampler2D uStMirror; uniform vec4 uStMir, uStMirU;\n#define MIRRORED(k) (k == int(uStMir.w + 0.5) && uStMir.w > -0.5)\nuniform vec3 uStRoom[${n}]; vec3 stRoom(vec3 p, vec3 r, int k) { vec3 a = uStRoom[k * 2], b = uStRoom[k * 2 + 1]; r += vec3(1e-5); vec3 q = (mix(a, b, step(0.0, r)) - p) / r; float t = min(q.x, min(q.y, q.z)); vec3 h = p + r * t, c, e = min(h - a, b - h);
  if (t == q.y) { c = r.y > 0.0 ? vec3(0.78, 0.77, 0.74) : vec3(0.50, 0.46, 0.40) * (0.92 + 0.16 * mn(h.xz * 9.0)); if (r.y > 0.0) { vec2 w = (h.xz - a.xz) / (b.xz - a.xz), d = (fract(w * 2.0) - 0.5) * 0.5 * (b.xz - a.xz); if (length(d) < 0.09) c = vec3(2.6, 2.5, 2.3); } else c *= 0.7 + 0.3 * smoothstep(0.0, 0.6, min(e.x, e.z)); }
  else { c = vec3(0.70, 0.68, 0.62); c *= 0.66 + 0.34 * smoothstep(0.0, 0.7, min(e.y, t == q.x ? e.z : e.x)); } return c; }`;
const SURF = /* glsl */`
  // (chrome: what it mirrors is laid on after the light, so none of the mall's painted streaks)
  if (f == 31) c = pow(vStT.rgb, vec3(2.2)) * 1.25;
  if (f >= 32 || f == 24) { float wide = max(length(fwidth(p)), 1e-5); vec3 raw = vStT.rgb;
    if (f == 40) { c *= 0.97 + 0.05 * mn(p * 1.1) + 0.05 * (mn(p * 95.0) - 0.5) * near; mR = 0.88; }
    // (cast and honed: clouds, a few blowholes, a joint every 1.8 m)
    else if (f == 41) { c *= 0.90 + 0.12 * mn(p * 0.9) + 0.08 * mn(p * 5.3) + 0.06 * (mn(p * 70.0) - 0.5) * near; c *= 1.0 - 0.35 * near * smoothstep(0.83, 0.88, mn(p * 41.0)) ; mR = 0.72; }
    else if (f == 42) { float b = floor(p.y / 0.14), v = mh(vec2(b, 3.0)); c *= 0.80 + 0.34 * v; c *= 0.88 + 0.22 * mn(vec2(p.x * 2.0 + v * 40.0, p.y * 60.0)); c *= 1.0 - 0.7 * stJoint(p.y, 0.14, 0.006); mR = 0.6; }
    // (paving: long stones, half a stone over in each course, a few darker)
    else if (f == 43) { vec2 q = p / vec2(0.6, 0.3); float r = floor(q.y); q.x += 0.5 * mod(r, 2.0) + 0.17 * mh(vec2(r, 2.0)); vec2 t = floor(q); float v = mh(t), g = max(stJoint(q.x * 0.6, 0.6, 0.006), stJoint(p.y, 0.3, 0.006)); c *= 0.84 + 0.22 * v; c *= 0.90 + 0.14 * mn(p * 0.6) + 0.10 * (mn(p * 130.0 + v * 9.0) - 0.5) * near; c *= 1.0 - 0.45 * g; mR = 0.86; }
    else if (f == 44) { mR = 0.42; c *= 0.97 + 0.05 * mn(p * 2.0); }
    else if (f == 45) { float w = cos(p.x * 6.2832 / 0.2); mR = 0.4; mM = 0.6; c *= 0.94 + 0.06 * w; }
    else if (f == 46) { vec2 g = stChip(p, 0.26); c *= mix(0.62, 1.12, g.y) * (1.0 - 0.5 * smoothstep(0.42, 0.5, g.x)); mR = 0.9; }
    else if (f == 47) { c = stSign(raw, false).rgb; mR = 0.45; }
    else if (f == 48) { vec4 s = int(raw.b * 255.0 + 0.5) > 22 ? stSign(raw, false) : stSign(raw, LIVE_CELL(int(raw.b * 255.0 + 0.5))); mE = s.rgb * mix(0.62, 0.42, uNight); c = s.rgb * 0.05; mR = 0.18; }
    else if (f == 50) { c = vec3(0.86, 0.84, 0.80); mE = vec3(1.0, 0.86, 0.66) * uNight * 0.9; mR = 0.5; }
    // (blisters 25 mm across every 67 mm, off set, as the tactile stones at a platform's edge)
    else if (f == 51) { vec2 q = p / 0.0667, e = (fract(q) - 0.5) * 0.0667; float r = length(e), seen = clamp(1.5 - wide * 60.0, 0.0, 1.0), dome = smoothstep(0.0135, 0.0095, r); c *= 0.86 + 0.10 * mn(p * 2.1) + 0.14 * dome * seen; c *= 1.0 - 0.3 * stJoint(p.x, 0.4, 0.004); if (r > 0.006 && r < 0.0135) mBend.xz += e / r * 0.8 * seen; mR = 0.7; }
    // (a mirror: the room worked out behind the glass; \`raw.b\` which)
#ifdef MIRRORED
    else if (f == 24 && MIRRORED(int(raw.b * 255.0 + 0.5))) { mE = texture2D(uStMirror, vec2(dot(mWp - uStMir.xyz, uStMirU.xyz), (mWp.y - uStMir.y) * uStMirU.w) + 0.5).rgb * vec3(0.90, 0.93, 0.92) / (2.6 * max(uMallLamps, 1e-3)); c = vec3(0.0); mR = 1.0; mM = 0.0; }
#endif
    else if (f == 24) { vec3 v = normalize(mWp + uMallAt - cameraPosition); c = stRoom(mWp, reflect(v, normalize(mWn)), int(raw.b * 255.0 + 0.5)) * vec3(0.90, 0.93, 0.92); mR = 0.6; mM = 0.0; }
    // (a cubicle's lock, \`raw.r\`: somebody in it)
    else if (f == 65) { c = raw.r > 0.5 ? vec3(0.62, 0.02, 0.015) : vec3(0.02, 0.34, 0.09); mE = c * 0.12; mR = 0.4; }
    else if (f == 66) { c *= 0.90 + 0.20 * (mn(vec2(p.x * 9.0 + p.y * 40.0, p.y * 1100.0)) - 0.5) * near; mR = 0.32; mM = 0.8; }
    else if (f == 54) { c *= 0.9 + 0.14 * mn(p * 3.0); mR = 0.7; }
    // (a gate's lit parts, \`raw.b\`: its lane, and which of them: 1 the screen on top, 2 the eye that reads a code, 3 the pad for a card, 4 the sign on its face, 5 the line up its post. Green lets through, red does not, white waits)
    else if (f == 55) { int id = int(raw.b * 255.0 + 0.5), lane = id & 7, sort = id >> 3, bit = 1 << lane; bool open = (int(uStGate.x) & bit) > 0, no = (int(uStGate.y) & bit) > 0; vec3 on = open ? vec3(0.04, 1.0, 0.22) : no ? vec3(1.0, 0.05, 0.02) : vec3(0.62, 0.82, 1.0); vec2 q = vec2(raw.r, 1.0 - raw.g) * 2.0 - 1.0; float d = 1.0; vec3 ink = on; c = vec3(0.010, 0.011, 0.013); mR = 0.10;
      if (sort == 1 || sort == 4) { q.x *= sort == 1 ? 1.72 : 2.67; float s = sort == 1 ? 1.0 : 1.25; vec2 a = q / s; if (no) { vec2 r = vec2(a.x + a.y, a.x - a.y) * 0.7071; d = min(max(abs(r.x) - 0.09, abs(r.y) - 0.55), max(abs(r.y) - 0.09, abs(r.x) - 0.55)); } else if (open) d = min(max(abs(a.x) - 0.10, abs(a.y + 0.12) - 0.45), max(abs(abs(a.x) + a.y - 0.42) - 0.11, abs(a.y - 0.18) - 0.34)); else { d = 9.0; for (int k = 0; k < 3; k++) d = min(d, max(abs(abs(a.x) + a.y - 0.55 + 0.42 * float(k)) - 0.075, abs(a.x) - 0.42)); } d *= s; if (sort == 1) { d = min(d, max(abs(q.y + 0.90) - 0.045, abs(q.x) - 1.5)); c += on * 0.012; } }
      else if (sort == 2) { q.x *= 1.2; vec2 a = abs(q); d = max(max(a.x - 0.92, a.y - 0.76), 0.62 - min(a.x + 0.16, a.y)); d = max(d, -max(a.x - 0.86, a.y - 0.70)); float l = length(q - vec2(0.0, 0.18)); c = mix(vec3(0.02, 0.022, 0.03), c, smoothstep(0.24, 0.30, l)); if (l < 0.10) c = vec3(0.05, 0.03, 0.08); ink = vec3(0.7, 0.8, 0.9); mE += vec3(1.0, 0.03, 0.01) * 0.30 * exp(-abs(q.y + 0.22) * 26.0) * smoothstep(0.9, 0.7, a.x); }
      else if (sort == 3) { q.x *= 1.59; vec2 a = q + vec2(0.62, 0.0); float l = length(a), g = abs(fract((l - 0.30) / 0.30 + 0.5) - 0.5) * 0.30 - 0.055; d = max(max(g, abs(a.y) - 0.62 * a.x), max(l - 1.30, 0.22 - l)); d = min(d, abs(max(abs(q.x) - 1.42, abs(q.y) - 0.86)) - 0.025); }
      float w = max(fwidth(q.x), fwidth(q.y)) + 1e-4; if (sort == 5) { c = vec3(0.3); mE = on * 0.34; mR = 0.4; } else mE += ink * clamp(0.5 - d / w, 0.0, 1.0) * (sort == 4 ? 0.42 : 0.30); }
    else if (f == 56) { c *= 0.86 + 0.24 * stChip(p, 0.03).y * near + 0.12 * (1.0 - near); mR = 0.46; mM = 0.7; }
    // (a ceiling of slats 80 mm wide, a dark gap of 20 between them)
    else if (f == 57) { float b = floor(p.y / 0.1), x = fract(p.y / 0.1), v = mh(vec2(b, 11.0)), len = floor((p.x + v * 3.0) / 3.0), u = mh(vec2(b, len)); c *= 0.82 + 0.30 * u; c *= 0.90 + 0.18 * mn(vec2(p.x * 2.2 + u * 60.0, p.y * 75.0)) * near + 0.09 * (1.0 - near); float gap = stJoint(p.y, 0.1, 0.022); c *= 1.0 - 0.88 * gap; mR = 0.55; }
    // (sheet metal, a standing seam every 0.45 m down the slope)
    else if (f == 58) { vec3 wn = normalize(mWn); bool ns = abs(wn.z) >= abs(wn.x); float x = ns ? mWp.x : mWp.z, e = (fract(x / 0.45) - 0.5) * 0.45, seen = clamp(1.4 - fwidth(x) * 40.0, 0.0, 1.0); float rib = 0.225 - abs(e); c *= 0.93 + 0.10 * mh(vec2(floor(x / 0.45), 7.0)) + 0.05 * mn(mWp.xz * 0.5); if (rib < 0.022) { float s = e > 0.0 ? -1.0 : 1.0; mBend += (ns ? vec3(1, 0, 0) : vec3(0, 0, 1)) * s * 0.9 * seen; } c *= 1.0 - 0.35 * seen * smoothstep(0.05, 0.022, rib) * step(0.022, rib); mR = 0.46; mM = 0.35; }
    else if (f == 59) { vec2 cell = vec2(0.166); float g = max(stJoint(p.x, 0.166, 0.003), stJoint(p.y, 0.166, 0.003)), bar = stJoint(p.x, 0.0332, 0.0008) * near; c = mix(vec3(0.010, 0.013, 0.024), vec3(0.16, 0.18, 0.2), max(g * 0.8, bar * 0.5)); mR = 0.12; }
    // (terrazzo: chips of marble in pale cement, ground flat, in bays 1.2 m square with a thread of brass between)
    else if (f == 60) { vec2 bay = floor(p / 1.2); float v = mh(bay), seen = clamp(1.25 - wide * 55.0, 0.0, 1.0); vec3 mean = c * vec3(0.93, 0.90, 0.87), g = mean; if (seen > 0.0) { vec2 a = stChip(p, 0.034), b = vec2(0.0); float ka = smoothstep(0.34, 0.31, a.x), kb = 0.0, fine = clamp(2.0 - wide * 250.0, 0.0, 1.0);
      // (the small ones, 12 mm, only while a pixel is under 8 mm; past it their mean)
      if (fine > 0.0) { b = stChip(p + 3.7, 0.012); kb = smoothstep(0.34, 0.30, b.x); } vec3 chip = a.y < 0.34 ? vec3(0.47, 0.30, 0.20) : a.y < 0.55 ? vec3(0.20, 0.17, 0.15) : a.y < 0.8 ? vec3(0.80, 0.74, 0.64) : vec3(0.60, 0.50, 0.38), chip2 = b.y < 0.5 ? c * 0.72 : c * 1.12; g = mix(mix(c * 0.97, mix(c, chip2, kb), fine), chip, ka * 0.55); } c = mix(mean, g, seen); c *= 0.96 + 0.06 * v; c *= 0.96 + 0.07 * mn(p * 0.8); float thread = max(stJoint(p.x, 1.2, 0.004), stJoint(p.y, 1.2, 0.004)); c = mix(c, vec3(0.52, 0.38, 0.18), thread * 0.8); mR = 0.24 + 0.10 * mn(p * 1.7) + 0.05 * mn(p * 11.0) * near; }
    // (half-round flutes 40 mm wide, upright)
    else if (f == 61) { float x = fract(p.x / 0.04) * 2.0 - 1.0, seen = clamp(1.4 - wide * 60.0, 0.0, 1.0), v = mh(vec2(floor(p.x / 0.04), 5.0)); vec3 t = vec3(normalize(vec2(-mWn.z, mWn.x) + 1e-5), 0.0); mBend += vec3(t.x, 0.0, t.y) * x * 0.95 * seen; c *= 0.84 + 0.24 * v; c *= 0.92 + 0.14 * mn(vec2(p.x * 90.0, p.y * 3.0 + v * 20.0)) * near; c *= mix(0.86, 1.0 - 0.6 * smoothstep(0.7, 1.0, abs(x)), seen); mR = 0.5; }
    // (rammed laterite: lifts a hand high, each its own red, grit and small stones in it, the line between them never straight)
    else if (f == 62) { float y = p.y + 0.030 * mn(vec2(p.x * 0.7, floor(p.y / 0.4))) + 0.012 * mn(p * vec2(3.1, 1.0)), k = y / 0.115, b = floor(k), v = mh(vec2(b, 21.0)), e = fract(k); vec3 red = mix(vec3(0.44, 0.17, 0.075), vec3(0.62, 0.34, 0.17), v); red = mix(red, vec3(0.66, 0.46, 0.29), step(0.93, v) * 0.7); c = red * (0.85 + 0.25 * mn(p * vec2(1.4, 5.0) + v * 9.0)); if (near > 0.0) { c *= 0.80 + 0.40 * mix(0.5, mn(p * 62.0) * 0.6 + mn(p * 151.0) * 0.4, near); vec2 s = stChip(p, 0.045); c = mix(c, vec3(0.58, 0.48, 0.38) * (0.6 + 0.6 * s.y), step(0.90, s.y) * smoothstep(0.20, 0.12, s.x) * near * 0.55); } c *= 1.0 - 0.30 * smoothstep(0.12, 0.0, e) * clamp(1.4 - wide * 25.0, 0.0, 1.0); mR = 0.94; }
    // (clay blocks pierced through, 120 mm thick: the sides of a hole are seen at a slant; what is past it is a room, a wall, or, from indoors, the day)
    else if (f == 63) { int kind = int(raw.b * 255.0 + 0.5); c = mix(vec3(0.44, 0.17, 0.085), vec3(0.58, 0.27, 0.14), mh(floor(p / 0.42) + 3.0)) * (0.86 + 0.22 * mn(p * 23.0) * near); float seen = clamp(1.5 - wide * 30.0, 0.0, 1.0), g = max(stJoint(p.x, 0.42, 0.006), stJoint(p.y, 0.42, 0.006)); c *= 1.0 - 0.4 * g;
      vec3 wn = normalize(mWn), v = normalize(cameraPosition - uMallAt - mWp), side = normalize(vec3(-wn.z, 0.0, wn.x)); // (carved 3 cm into the clay, not through it: the cut's side met on the way in, else its floor, darker by its corners)
      vec2 off = vec2(dot(v, side), v.y) / max(0.22, abs(dot(v, wn))) * 0.03; float h = stHole(p); vec3 cut = c;
      if (h > 0.5 && seen > 0.0) { float t = 1.0; bool wall = false; for (int i = 1; i <= 10; i++) { if (stHole(p - off * float(i) / 10.0) < 0.5) { t = float(i) / 10.0; wall = true; break; } } vec2 q = p - off * t; float ao = 0.0; for (int i = 0; i < 4; i++) { vec2 o = i < 2 ? vec2(i == 0 ? 0.012 : -0.012, 0.0) : vec2(0.0, i == 2 ? 0.012 : -0.026); ao += stHole(q + o) * 0.25; }
        cut = wall ? c * mix(0.92, 0.50, t) : c * vec3(0.60, 0.52, 0.50) * (0.55 + 0.45 * ao); if (kind == 0) mE += vec3(1.0, 0.62, 0.32) * 0.022 * uStLamp.y * t * seen; }
      else if (seen > 0.0) cut = c * (1.0 + 0.16 * (1.0 - stHole(p) ) * stHole(p + vec2(0.0, 0.004)));
      // (far off, the mean of the carving)
      c = mix(c * (h > 0.5 ? 0.66 : 1.0), cut, seen); mR = 0.85; }
    else if (f == 64) { c *= 0.6 + 0.7 * mn(p * 31.0) * near + 0.35 * (1.0 - near); mR = 1.0; } }
`;
/** the station's one material: solid, or its glass. \`from\`: how a mesh's own numbers come to the station's axes (scale, then added to z) */
export function stationMaterial(t: StationTold, from: [number, number], glass = false, /** its tiles' depth (Quality.mallRelief) */ tiles = 0, /** made to ask the light system */ lamps = false, /** the rooms its mirrors look into, two corners each (none: the station's own toilets) */ rooms: THREE.Vector3[] | null = null): THREE.MeshStandardMaterial {
  const m = mallMaterial({ glass, lamps: t.uMallLamps, shine: noShine(), level: 0, relief: { scans: null, size: 0, steps: 0, tiles } }), was = m.onBeforeCompile.bind(m); if (glass) { m.opacity = 1; m.color.set(0xffffff); }
  m.onBeforeCompile = (s, r) => { was(s, r); Object.assign(s.uniforms, t, { uStFrom: { value: new THREE.Vector2(...from) } }); if (rooms) s.uniforms.uStRoom = { value: rooms };
    const cut = (of: 'vertexShader' | 'fragmentShader', a: string | RegExp, b: string): void => { const n = s[of].replace(a, () => b); if (n === s[of]) throw new Error(`station material: the mall's has changed (${a})`); s[of] = n; };
    cut('vertexShader', 'attribute vec4 tint;', 'attribute vec4 tint; attribute vec2 aBake; attribute vec3 aOwn; uniform vec2 uStFrom; varying vec2 vStUv; varying vec4 vStT; varying vec3 vStL;\n#ifdef USE_INSTANCING\nattribute vec4 aLight;\n#endif\n');
    // (where it is on the station itself, so its courses run with its walls whichever way it is turned)
    cut('vertexShader', /mWp = \(mat3[^;]*;/, 'mWp = mLocal.xyz; vStUv = aBake; vStT = tint; vStL = aOwn;\n#ifdef USE_INSTANCING\nvStL = aLight.rgb * aOwn.r; if (int(tint.a * 255.0 + 0.5) == 65) vStT.r = aLight.a;\n#endif\n');
    cut('vertexShader', 'mWn = mat3(modelMatrix) * mNorm;', 'mWn = mNorm;'); cut('vertexShader', 'vec4 mLocal = vec4(transformed, 1.0);', 'vec4 mLocal = vec4(transformed * uStFrom.x + vec3(0.0, 0.0, uStFrom.y), 1.0);');
    cut('fragmentShader', 'uniform float uMallLamps;', `\n#define LL_BAKED\n#define LL_ASK && uStGate.z > 0.5\n${PARS} uniform float uMallLamps;\n#define LIVE_CELL(k) (k == 2 || k == 3 || k == 9 || k == 10)\n`);
    if (glass) {
      cut('fragmentShader', 'diffuseColor.rgb *= mTint.rgb;', 'bool letters = int(mTint.a * 255.0 + 0.5) == 48; diffuseColor = vec4(1.0);');
      cut('fragmentShader', 'vec3 mE = vec3(0.0);', 'vec3 mE = vec3(0.0); float cutOut = 1.0; if (letters) { vec4 k = stSign(vStT.rgb, false); cutOut = k.a; diffuseColor.rgb = k.rgb * 0.7; mE = k.rgb * vec3(1.0, 0.88, 0.68) * 1.3 * uNight; mR = 0.3; } else diffuseColor.rgb = vec3(0.02, 0.028, 0.026);');
      cut('fragmentShader', '#include <opaque_fragment>', `if (letters) { if (cutOut < 0.02 || !gl_FrontFacing) discard; gl_FragColor = vec4(outgoingLight, cutOut); } else { vec3 v = normalize(vViewPosition); float e = 1.0 - abs(dot(normal, v)), one = 0.04 + 0.96 * e * e * e * e * e, fr = 2.0 * one / (1.0 + one), a = clamp(fr + 0.10, 0.0, 1.0); gl_FragColor = vec4((reflectedLight.directSpecular * (1.0 - 0.95 * uStLamp.w) + reflectedLight.indirectSpecular * 2.0 + diffuseColor.rgb * 0.10 * (0.3 + reflectedLight.indirectDiffuse)) / a, a); }`);
      cut('fragmentShader', '#include <lights_fragment_end>', `#include <lights_fragment_end>\n if (letters) { vec3 stL = vStL; ${LIT} }`);
    } else {
      cut('fragmentShader', 'float mR = 0.8, mM = 0.0;', 'vec3 mBend = vec3(0.0); float mR = 0.8, mM = 0.0;'); cut('fragmentShader', '  diffuseColor = vec4(c * mLeft, diffuseColor.a); }', `${SURF}  diffuseColor = vec4(c * mLeft, diffuseColor.a); }`); cut('fragmentShader', '(viewMatrix * vec4(mNn, 0.0)).xyz', 'mat3(viewMatrix) * (uStWay * mNn)');
      cut('fragmentShader', '#include <normal_fragment_maps>', '#include <normal_fragment_maps>\nif (dot(mBend, mBend) > 0.0) normal = normalize(normal + mat3(viewMatrix) * (uStWay * mBend));');
      cut('fragmentShader', '#include <lights_fragment_end>', `#include <lights_fragment_end>\nvec3 stL = vStUv.x > 0.9999 ? vStL : texture2D(uStLight, vStUv).rgb; if (vStUv.x <= 0.9999) stL.b = sqrt(stL.b * stL.b + vStL.b * vStL.b);\nint fin = int(mTint.a * 255.0 + 0.5); float hMetal = fin == 31 || fin == 66 ? 1.0 : 0.0;\n${rooms ? '/* (sunlight only comes down: none of it can be above the heads of its windows, where a shadow as thin as a slab lets it through) */ { float h = mWp.y > 3.15 ? mWp.y - 3.3 : mWp.y, k = 1.0 - smoothstep(2.50, 2.60, h); reflectedLight.directDiffuse *= k; reflectedLight.directSpecular *= k; }\n' : ''}${LIT}\n${CHROME.replace('lines * 0.9', '(fin == 66 ? 0.16 + 0.10 * up : lines * 0.9)').replace('* 2.3 *', '* 4.2 *')}`);
    }
    s.fragmentShader = s.fragmentShader.replace('#include <color_pars_fragment>', `#include <color_pars_fragment>\n${rooms ? GLSL.replace(/vec3 stRoom\([\s\S]*?return c; }/, () => ROOMS(rooms.length)) : GLSL}`); };
  if (!lamps) (m.defines ??= {}).LL_NONE = '';
  m.customProgramCacheKey = () => `station-own-${glass ? 1 : 0}-${glass ? 0 : tiles}${rooms ? `-${rooms.length}` : ''}`; m.side = glass ? THREE.DoubleSide : THREE.FrontSide; m.forceSinglePass = true; return m; // (glass in one go: in three's two, the one for the backs calls them fronts, and the name showed through from the hall)
}
