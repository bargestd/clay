// The driver's desk of the Pesa Link, drawn (docs/research/train, step 3; Kobina, 29 Dec 2026: "build the driving physics and the desk"). Its model, what
// moves each part, and what its screens show are made in Rust (wasm/accra-train desk.rs, screen.rs); here are its material, its printed words and signs,
// and the picture its four screens share.
//
// Cost: nothing past its reach (Quality to be: `near`). Near: two draws a desk's level (solid; ink and glass), one 43 x 2 texture sent a frame (1.4 KB); the
// screens' picture is drawn again at most 12 times a second, only when what it shows has changed and a desk stands near. One 2048 x 2048 one-byte picture
// of words and signs, drawn once.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { wearNoiseTexture } from '../render/wearNoise';
import type { SharedUniforms } from '../render/materials';
import type { PesaPart } from '../workers/pesa.worker';
import * as K from '../wasm/train/accra_train.js';

const SHOW_W = 1920, SHOW_H = 640;
// a paint each (desk.rs `id`): colour, roughness, metal
export const PAINT: [number, number, number][] = [
  [0x2f343a, 0.72, 0], [0x363c42, 0.66, 0], [0x17191c, 0.42, 0], [0x2f3337, 0.55, 0], [0xb9bcbe, 0.3, 0.9], [0xe4e4de, 0.35, 0], [0xb3161a, 0.3, 0], [0xe9ae12, 0.3, 0], [0x1b58b4, 0.3, 0],
  [0x168a4a, 0.3, 0], [0xe0660f, 0.3, 0], [0x101214, 0.34, 0], [0xf0f0ea, 0.4, 0], [0xe9e9e2, 0.6, 0], [0xc01818, 0.4, 0], [0x15171a, 0.4, 0], [0xc4120f, 0.24, 0], [0xc4c6c8, 0.22, 1], [0x191b1d, 0.78, 0],
  [0x9b9fa2, 0.36, 0.95], [0x1b1d20, 0.6, 0], [0, 0.3, 0], [0, 0.3, 0], [0, 0.3, 0], [0, 0.3, 0], [0xdfe3e6, 0.6, 0], [0x0c0d0e, 0.6, 0], [0x0b0d0e, 0.04, 0], [0x060708, 0.9, 0],
  // the cab's own (cab.rs `id`): lining, dark frames, cloth, moulded black, floor, back wall, pale plastic, lamp, red, the step's edge, dark glass, blind, green plate, metal
  [0xd3d4cf, 0.5, 0], [0x2a2d30, 0.6, 0], [0x474a57, 0.95, 0], [0x3a3e41, 0.6, 0], [0x83878a, 0.75, 0], [0xc4c7c6, 0.45, 0], [0xd9d9d2, 0.42, 0], [0xf2efe6, 0.35, 0], [0xb01317, 0.25, 0], [0xd9a514, 0.6, 0], [0x1b2023, 0.06, 0], [0x14161a, 0.85, 0], [0x15302b, 0.42, 0], [0xb4b7b9, 0.33, 0.9],
];

/** the words, the signs, the letters and the gauges' faces, white on black: one byte a point */
function inkTexture(aniso: number): { map: THREE.Texture; wide: Float32Array } {
  const c = document.createElement('canvas'), U = 8;
  c.width = c.height = 256 * U;
  const g = c.getContext('2d', { alpha: false })!, font = (w: number, px: number): string => `${w} ${px}px "Helvetica Neue", Arial, sans-serif`;
  g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height);
  g.fillStyle = g.strokeStyle = '#fff'; g.textBaseline = 'middle'; g.textAlign = 'center'; g.lineCap = g.lineJoin = 'round';
  K.desk_words().split('\n').forEach((w, k) => { g.font = font(500, 40); g.fillText(w, ((k % 8) * 32 + 15.5) * U, ((k >> 3) * 8 + 4) * U + 2, 31 * U); });
  // the signs, each in a square of 128: 64 is its middle
  const P = (d: string, fill = false): void => { const p = new Path2D(d); if (fill) g.fill(p); else g.stroke(p); }, T = (t: string, px: number, y = 68): void => { g.font = font(700, px); g.fillText(t, 64, y); };
  const arcs = (): void => P('M30 34A46 46 0 0 0 30 94M98 34A46 46 0 0 1 98 94'), doors = (l: string): void => { P('M64 22V106'); P(l, true); };
  const signs: (() => void)[] = [
    () => { T('P', 66); arcs(); }, () => { P('M14 92H114M30 76H98M30 76V58H98V76M44 58V40M84 58V40'); }, () => { P('M64 20V62M40 34A38 38 0 1 0 88 34'); }, () => { T('P', 66); arcs(); P('M22 106L106 22'); }, () => { P('M46 28L100 64L46 100Z', true); },
    () => { P('M64 24A40 40 0 1 0 64.1 24M36 36L92 92M92 36L36 92'); }, () => { P('M64 26A38 38 0 1 0 64.1 26'); }, () => doors('M52 64L26 44V84Z'), () => doors('M30 44L56 64L30 84ZM98 44L72 64L98 84Z'), () => doors('M76 64L102 44V84Z'),
    () => { P('M20 54H40L78 34V94L40 74H20Z', true); P('M90 44Q102 64 90 84M100 32Q118 64 100 96'); }, () => { P('M20 54H40L78 34V94L40 74H20Z', true); P('M90 50Q98 64 90 78'); }, () => { P('M30 24H98L74 58H54Z', true); for (const [x, y] of [[64, 74], [52, 88], [76, 88], [40, 102], [64, 102], [88, 102]]) P(`M${x} ${y}l.1 .1`); },
    () => { P('M52 30A12 12 0 0 1 76 30V60A12 12 0 0 1 52 60Z', true); P('M38 56A26 26 0 0 0 90 56M64 84V104M46 104H82'); }, () => { P('M22 84Q64 30 106 84M64 84L84 48'); for (const x of [40, 64, 88]) P(`M${x} 100v6`); }, () => {},
  ];
  const cell = (k: number, f: () => void): void => { g.save(); g.translate((k % 16) * 16 * U, (96 + (k >> 4) * 16) * U); g.lineWidth = 9; f(); g.restore(); };
  signs.forEach((f, k) => cell(k, f));
  '1 2 3 4 5 6 7 8 9 0 ▲ ▼ ◀ ▶ C E . . . . 1 2 3 A 4 5 6 B 7 8 9 0'.split(' ').forEach((t, k) => { if (t !== '.') cell(32 + k, () => T(t, 84)); });
  // the letters the screens write with: a square of 64 each, the pen 8 in, 48 to an em
  const wide = new Float32Array(96);
  g.font = font(500, 48); g.textAlign = 'left';
  for (let k = 0; k < 95; k++) { const t = String.fromCharCode(32 + k); wide[k] = g.measureText(t).width / 48; g.fillText(t, (k % 32) * 64 + 8, (160 + (k >> 5) * 8) * U + 34); }
  // the gauges: 0 to 12 bar round three quarters; the working range marked
  for (let d = 0; d < 2; d++) {
    const x = (d * 64 + 32) * U, y = 224 * U, R = 32 * U, a = (b: number): number => -Math.PI * 1.25 + (b / 12) * Math.PI * 1.5;
    g.textAlign = 'center';
    for (let k = 0; k <= 60; k++) { const t = a(k / 5), big = k % 10 === 0, r0 = R * (big ? 0.74 : k % 5 === 0 ? 0.79 : 0.84); g.lineWidth = big ? 6 : 3; g.lineCap = 'butt'; g.beginPath(); g.moveTo(x + r0 * Math.cos(t), y + r0 * Math.sin(t)); g.lineTo(x + R * 0.91 * Math.cos(t), y + R * 0.91 * Math.sin(t)); g.stroke();
      if (big) { g.font = font(600, 46); g.fillText(String(k / 5), x + R * 0.57 * Math.cos(t), y + R * 0.57 * Math.sin(t) + 2); } }
    g.lineWidth = 9; g.beginPath(); g.arc(x, y, R * 0.95, a(d ? 0 : 8.5), a(d ? 3.8 : 10)); g.stroke();
    g.font = font(500, 34); g.fillText('bar', x, y + R * 0.38); g.font = font(500, 26); g.fillText(d ? 'BRAKE CYLINDERS' : 'RESERVOIR  PIPE', x, y + R * 0.78, R * 0.95);
  }
  const map = new THREE.CanvasTexture(c);
  map.format = THREE.RedFormat; map.flipY = false; map.generateMipmaps = true; map.minFilter = THREE.LinearMipmapLinearFilter; map.anisotropy = aniso; map.unpackAlignment = 1;
  memory.add('trains', 2048 * 2048 * 1.34);
  return { map, wide };
}

const VERT = /* glsl */`
attribute vec4 aP;
attribute vec4 iState;
uniform highp sampler2D uParts; uniform highp sampler2D uMoved;
varying vec3 vAt; varying vec2 vUvP; flat varying int vId; flat varying vec4 vPart; flat varying float vLive; flat varying vec2 vWays; flat varying vec3 vCarX; flat varying vec3 vCarZ;
vec3 dkTurn(vec3 p, vec3 k, float a) { float c = cos(a), s = sin(a); return p * c + cross(k, p) * s + k * dot(k, p) * (1.0 - c); }
void deskMove(inout vec3 p, inout vec3 n) {
  int part = int(aP.y + 0.5) - 1; vPart = vec4(0.0);
  if (part > 248) {       // the cab's doors, by the car's own state (doors.rs HINGE): the outer ones in about their back edge, the inner one into the cab
    bool inner = part == 250; float g = inner ? -1.0 : sign(p.z), a = (inner ? 1.57 : 1.36) * smoothstep(0.0, 1.0, inner ? iState.w : p.z < 0.0 ? iState.y : iState.z), c = cos(a), s = sin(a); vec2 h = inner ? vec2(18.03, -0.322) : vec2(18.12, 1.385);
    vec2 q = vec2(p.x, p.z * g) - h, m = vec2(n.x, n.z * g); q = vec2(q.x * c + q.y * s, q.y * c - q.x * s); m = vec2(m.x * c + m.y * s, m.y * c - m.x * s); p.x = q.x + h.x; p.z = (q.y + h.y) * g; n.x = m.x; n.z = m.y * g; return;
  }
  if (part < 0) return;
  vPart = texelFetch(uMoved, ivec2(part, iState.x > 0.5 ? 0 : 1), 0);
  vec4 o = texelFetch(uParts, ivec2(part * 2, 0), 0), k = texelFetch(uParts, ivec2(part * 2 + 1, 0), 0);
  if (o.w > 1.5) { p += k.xyz * dot(p - o.xyz, k.xyz) * (vPart.x - 1.0); return; }        // (drawn out: the blind)
  if (o.w > 0.5) { p += k.xyz * vPart.x; return; }
  p = o.xyz + dkTurn(p - o.xyz, k.xyz, vPart.x); n = dkTurn(n, k.xyz, vPart.x);
}`;
const FRAG = /* glsl */`
varying vec3 vAt; varying vec2 vUvP; flat varying int vId; flat varying vec4 vPart; flat varying float vLive; flat varying vec2 vWays;
uniform vec4 uPaint[${PAINT.length}]; uniform float uMetal[${PAINT.length}];
uniform sampler2D uTrNoise; uniform sampler2D uInk; uniform sampler2D uShow; uniform float uNight; uniform vec3 uCab;   // (the cab's lamp, the instruments' light, the sky let in)
float dkOpen; vec3 dkGlow; flat varying vec3 vCarX; flat varying vec3 vCarZ;
// how much of the sun reaches a place in the cab: through which window the way to it goes. The windscreen as pesa.ts fits it, its shield's edges; the side
// windows and the doors' by straight edges; the desk and the seat in the way. (The shell that casts for the car is far too coarse to be seen from in here)
float dkSun(vec3 o, vec3 s) {
  float lit = 0.0;
  if (abs(s.z) > 1e-3) { float t = (sign(s.z) * 1.41 - o.z) / s.z; vec2 p = o.xy + s.xy * t; float w = 0.003 + 0.006 * max(t, 0.0);
    float a = max(max(18.89 - p.x, 2.20 - p.y + 0.02 * abs(p.x - 19.2)), max(dot(p - vec2(19.42, 2.23), vec2(0.786, -0.618)), dot(p - vec2(18.93, 2.99), vec2(0.388, 0.922))));
    vec2 q = abs(p - vec2(18.385, 2.785)) - vec2(0.075, 0.155); a = min(a, length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - 0.10); if ((s.z < 0.0 ? vWays.x : vWays.y) > 0.3) a = min(a, max(abs(p.x - 18.375) - 0.265, abs(p.y - 2.27) - 0.83)); if (t > 0.0) lit = smoothstep(w, -w, a); }
  if (s.x > 1e-3 && lit < 1.0) { float t = (20.2 - o.x) / s.x; vec3 p; for (int k = 0; k < 3; k++) { p = o + s * t; float z = p.y - 3.0, y = min(p.z * p.z, 1.5); t += (20.4404 - 0.8947 * z - 0.3934 * z * z - y * (0.0679 + 0.0194 * z + 0.0321 * y) - p.x) / (s.x + (0.8947 + 0.7868 * clamp(z, -0.5, 0.6)) * s.y + 0.1358 * p.z * s.z); }
    p = o + s * t; float w = 0.003 + 0.006 * max(t, 0.0); if (t > 0.0) lit = max(lit, smoothstep(w, -w, max(abs(p.z) - 0.87 - 0.21 * (p.y - 2.67), max(2.71 - p.y, p.y - 3.372)))); }
  return lit;
}
float dkBox(vec3 o, vec3 i, vec3 a, vec3 b) { vec3 x = (a - o) * i, y = (b - o) * i, m = min(x, y), n = max(x, y); float t0 = max(max(m.x, m.y), m.z), t1 = min(min(n.x, n.y), n.z); return t1 > max(t0, 0.02) ? 0.0 : 1.0; }
vec3 trShift = vec3(0.0);
const vec4 dkRect[4] = vec4[4](vec4(0.0, ${(484 / SHOW_H).toFixed(5)}, 0.25, ${(156 / SHOW_H).toFixed(5)}), vec4(0.0, 0.0, 0.33333, 0.75), vec4(0.33333, 0.0, 0.33333, 0.75), vec4(0.66667, 0.0, 0.33333, 0.75));`;

function material(shared: SharedUniforms, u: Record<string, THREE.IUniform>, over: boolean): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, transparent: over, depthWrite: !over });
  if (over) { m.premultipliedAlpha = true; m.polygonOffset = true; m.polygonOffsetFactor = -1; m.polygonOffsetUnits = -2; }
  const col = new THREE.Color(), paint = PAINT.map(([h, r]) => { col.setHex(h); return new THREE.Vector4(col.r, col.g, col.b, r); });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, { uPaint: { value: paint }, uMetal: { value: PAINT.map((p) => p[2]) }, uTrNoise: { value: wearNoiseTexture() }, uNight: shared.uNight });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT}`)
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\nvec3 dkPos = position; deskMove(dkPos, objectNormal);')
      .replace('#include <begin_vertex>', 'vec3 transformed = dkPos; vId = int(aP.x + 0.5); vAt = aP.y > 249.5 ? dkPos : position; vWays = iState.yz; vUvP = aP.zw; vLive = iState.x; vCarX = normalize((modelMatrix * instanceMatrix)[0].xyz); vCarZ = normalize((modelMatrix * instanceMatrix)[2].xyz);');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG}`)
      .replace('#include <color_fragment>', over ? /* glsl */`
        diffuseColor.rgb = uPaint[vId].rgb; dkGlow = vec3(0.0);
        if (vId == 27) diffuseColor.a = 0.02; else if (vId == 40) diffuseColor.a = 0.86;
        else { diffuseColor.a = texture2D(uInk, vUvP / 256.0).r; if (vId == 25) dkGlow = diffuseColor.rgb * vLive * uCab.y * mix(0.03, 0.10, uNight); }` : /* glsl */`
        vec3 dkC = uPaint[vId].rgb; dkGlow = vec3(0.0); float dkRough = uPaint[vId].a, dkMetal = uMetal[vId];
        if (vId == 20) { // a loudspeaker's grille: a sheet of holes
          vec2 q = (vUvP - 128.0) * 0.105; q.y *= 1.1547; q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = fract(q) - 0.5; float w = fwidth(q.x), h = smoothstep(0.32 + w, 0.32 - w, length(f)); dkC *= mix(1.0 - 0.75 * h, 0.72, smoothstep(0.3, 0.8, w));
        } else if (vId == 19) { // chequer plate, trodden: bars raised two ways by turns
          vec2 q = vUvP / 4.6, c = floor(q), f = fract(q) - 0.5; float t = mod(c.x + c.y, 2.0) > 0.5 ? 0.7854 : -0.7854; f = mat2(cos(t), sin(t), -sin(t), cos(t)) * f; float w = fwidth(q.x), h = smoothstep(0.10 + w, 0.10 - w, abs(f.y)) * smoothstep(0.42 + w, 0.42 - w, abs(f.x));
          float g = textureLod(uTrNoise, vAt.xz * 1.3, 0.0).r; dkC *= mix(mix(0.42, 1.0, h), 0.55, smoothstep(0.3, 0.8, w)) * (0.65 + 0.5 * g); dkRough = mix(0.62, 0.3, h);
        } else if (vId < 3 || vId == 18) { // moulded plastic: a fine grain, and where hands and dust go
          float g = textureLod(uTrNoise, vec2(vAt.x * 1.7 + vAt.y, vAt.z * 1.3), 0.0).g; dkC *= 0.965 + 0.07 * g; dkRough += 0.10 * (g - 0.5);
        }
        bool dkCab = vId >= 29; vec2 dkL = dkCab ? vUvP * vUvP / 65025.0 : vec2(0.0);        // (the light worked out for each of the cab's corners: sky, lamps)
        if (dkCab) {
          vec2 q = vec2(vAt.x + vAt.y * 0.31, vAt.z + vAt.y * 0.53); vec4 g = textureLod(uTrNoise, q * 0.9, 0.0);
          if (vId == 29 || vId == 34) { dkC *= 0.95 + 0.07 * g.r; dkC = mix(dkC, vec3(0.30, 0.25, 0.19), 0.16 * smoothstep(0.42, 0.8, g.g) * smoothstep(2.5, 1.5, vAt.y)); dkRough += 0.14 * (g.b - 0.5); }
          else if (vId == 33) { vec4 h = texture2D(uTrNoise, vAt.xz * 9.0); dkC *= 0.80 + 0.35 * h.r; dkC = mix(dkC, vec3(0.20, 0.13, 0.08), 0.35 * g.g * smoothstep(19.3, 18.4, vAt.x)); dkRough = 0.62 + 0.25 * g.r; }
          else if (vId == 31) { // cloth: a dark wool flecked with grey and violet, every fleck its own; worn paler where one sits
            vec3 cn = abs(cross(dFdx(vAt), dFdy(vAt))); vec2 w = (cn.y > cn.x && cn.y > cn.z ? vAt.xz : cn.x > cn.z ? vAt.zy : vAt.xy) * 6.7; vec3 h = texture2D(uTrNoise, w).rgb, i = texture2D(uTrNoise, w.yx * 1.93 + 0.37).rgb; float f = smoothstep(0.05, 0.012, max(fwidth(w.x), fwidth(w.y)));
            dkC = mix(dkC, dkC * (0.45 + 1.1 * h.r), f); dkC += vec3(0.035, 0.030, 0.055) * smoothstep(0.58, 0.72, i.g) * mix(0.35, 1.0, f); dkC *= 0.92 + 0.28 * g.r; }
          else if (vId == 38) { float s = fract((vAt.z + vAt.x) * 6.0), e = fwidth(vAt.z) * 6.0 + 1e-4; dkC = mix(vec3(0.02), dkC, smoothstep(0.0, e, s - 0.02) * smoothstep(0.52 + e, 0.52, s)) * (0.7 + 0.3 * g.r); }
          else if (vId == 36) dkGlow = uCab.x * vec3(1.0, 0.94, 0.84) * 2.4;
        }
        if (vId >= 5 && vId <= 10) { dkGlow = (vId == 5 ? vec3(1.0, 0.97, 0.88) : dkC * vec3(1.35) + 0.03) * vPart.y * mix(2.2, 0.6, uNight) * mix(0.35, 1.0, uCab.y); dkC *= vPart.w > 0.5 ? 0.22 : 0.6; }
        if (vId >= 21 && vId <= 24) { vec4 r = dkRect[vId - 21]; vec2 uv = vUvP / 255.0; dkC = vec3(0.004); dkGlow = vLive > 0.5 ? texture2D(uShow, r.xy + vec2(uv.x, uv.y) * r.zw).rgb * mix(1.15, 0.30, uNight) * mix(0.25, 1.0, uCab.y) : vec3(0.0); }
        if (vId == 13 && vAt.x > 18.5) dkGlow = dkC * vLive * uCab.y * uNight * 0.09;        // (the desk's gauges are lit, the cabinet's meters are not)
        dkGlow += vPart.z * (vec3(0.05, 0.075, 0.10) + dkC * 0.25) * mix(1.0, 0.25, uNight);        // (what the hand is on)
        dkGlow += dkC * uNight * vLive * uCab.y * (dkCab ? 0.016 * smoothstep(18.6, 19.8, vAt.x) : 0.12 * smoothstep(1.9, 2.4, vAt.y));        // (what the screens throw on it)
        // less light comes in low down, and under the hood
        #if NUM_SUN_LIGHTS > 0
          vec2 dkEye = vec2(3.8, 4.8);
        #else
          vec2 dkEye = vec2(2.1, 2.8);        // (Low and Medium: their plain sky light is stronger, and nothing after it draws the picture together)
        #endif
        dkOpen = dkCab ? dkL.x * dkEye.x : uCab.z * dkEye.y * mix(0.30, 1.0, smoothstep(1.7, 2.36, vAt.y));
        diffuseColor.rgb = dkC;`)
      .replace('#include <roughnessmap_fragment>', over ? 'float roughnessFactor = vId == 27 ? 0.09 : vId == 40 ? 0.9 : 0.6;' : 'float roughnessFactor = clamp(dkRough, 0.03, 1.0);')
      .replace('#include <metalnessmap_fragment>', over ? 'float metalnessFactor = 0.0;' : 'float metalnessFactor = dkMetal;')
      .replace('#include <normal_fragment_maps>', over ? '' : /* glsl */`
        if ((vId < 3 || vId == 29 || vId == 32 || vId == 33) && fwidth(vAt.x) + fwidth(vAt.z) < 0.006) { vec2 q = vec2(vAt.x + vAt.y * 0.7, vAt.z + vAt.y * 0.4); vec2 r = mat2(0.8, 0.6, -0.6, 0.8) * q * 31.7; q *= 23.0;
          // (the fine part of the noise alone: its broad part would show as blotches where the sun strikes along it)
          vec3 a = texture2D(uTrNoise, q).rgb - texture2D(uTrNoise, q, 3.0).rgb, b = texture2D(uTrNoise, r).rgb - texture2D(uTrNoise, r, 3.0).rgb; normal = normalize(normal + 0.055 * (a + b)); }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\ntotalEmissiveRadiance += dkGlow; ${over ? '' : 'totalEmissiveRadiance += diffuseColor.rgb * uCab.x * vec3(1.0, 0.93, 0.82) * (dkCab ? dkL.y * 1.05 : 0.20 + 0.28 * max(0.0, dot(normal, (viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)));'}`)
      // (the car's own shadow is asked for outside it, nine metres toward the sun: what stands round the train still shades the cab)
      .replace('#include <shadowmap_pars_fragment>', THREE.ShaderChunk.shadowmap_pars_fragment.replace(/vSunShadowWorldPosition\.xyz/g, '( vSunShadowWorldPosition.xyz + trShift )'))
      .replace('#include <lights_fragment_begin>', /* glsl */`
        // (the lit presets' sun is three's SunLight, the others' a DirectionalLight)
        #if NUM_SUN_LIGHTS > 0
          #define DK_SUN sunLights[0].direction
        #elif NUM_DIR_LIGHTS > 0
          #define DK_SUN directionalLights[0].direction
        #endif
        #ifdef DK_SUN
          vec3 dkW = (vec4(DK_SUN, 0.0) * viewMatrix).xyz; trShift = dkW * 9.0;
        #endif
        #include <lights_fragment_begin>
        #ifdef DK_SUN
        { vec3 s = vec3(dot(dkW, vCarX), dot(dkW, cross(vCarZ, vCarX)), dot(dkW, vCarZ)); float a = dot(reflectedLight.directDiffuse + reflectedLight.directSpecular, vec3(1.0)) > 1e-5 ? dkSun(vAt, s) : 0.0;
          if (a > 0.0 && (vId == 29 || vId == 33 || vId == 34)) { vec3 i = 1.0 / (s + vec3(equal(s, vec3(0.0))) * 1e-5); a *= dkBox(vAt, i, vec3(19.84, 1.6, -1.3), vec3(20.6, 2.62, 1.3)) * dkBox(vAt, i, vec3(18.92, 2.1, -0.23), vec3(19.06, 2.68, 0.23)) * dkBox(vAt, i, vec3(19.0, 1.95, -0.24), vec3(19.52, 2.13, 0.24)); }
          reflectedLight.directDiffuse *= a; reflectedLight.directSpecular *= a; }
        #endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${over ? 'if (vId == 27) { material.diffuseColor *= 0.0; material.diffuseContribution *= 0.0; }' : 'if (vId < 3 || vId == 18 || (vId > 30 && vId < 34)) { material.specularColor *= 0.4; material.specularColorBlended *= 0.4; }'}`)
      .replace('#include <aomap_fragment>', over ? 'reflectedLight.indirectDiffuse *= uCab.z; reflectedLight.indirectSpecular *= uCab.z * 0.6;' : /* glsl */`reflectedLight.indirectDiffuse *= dkOpen; reflectedLight.indirectSpecular *= min(dkOpen, 1.0) * 0.7;
        // (between white walls light has met them more than once, and lost most of the sky's blue and the ground's red)
        { const vec3 L = vec3(0.2126, 0.7152, 0.0722); reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, diffuseColor.rgb * dot(reflectedLight.indirectDiffuse, L) / max(dot(diffuseColor.rgb, L), 1e-4), 0.93); reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, vec3(dot(reflectedLight.indirectSpecular, L)), 0.9);
          if (!dkCab) reflectedLight.indirectDiffuse *= vec3(1.12, 1.0, 0.84); }`)
      .replace('#include <premultiplied_alpha_fragment>', over ? 'if (vId != 27) gl_FragColor.rgb *= gl_FragColor.a;' : '');
  };
  m.defines = { ...m.defines, HERO_PROBE: '' };
  m.customProgramCacheKey = () => (over ? 'pesa-desk-ink' : 'pesa-desk');
  return m;
}

/** the one picture all four screens show: plates and letters from Rust, drawn at once */
class Show {
  readonly target: THREE.WebGLRenderTarget;
  private readonly scene = new THREE.Scene(); private readonly cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
  private readonly buf = new THREE.InstancedInterleavedBuffer(new Float32Array(16 * 1400), 16); private readonly geo = new THREE.InstancedBufferGeometry();
  drawn = 0;
  constructor(private readonly renderer: THREE.WebGLRenderer, ink: THREE.Texture, scale: number, aniso: number) {
    this.target = new THREE.WebGLRenderTarget(SHOW_W * scale, SHOW_H * scale, { depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, colorSpace: THREE.SRGBColorSpace, anisotropy: aniso });
    memory.add('trains', SHOW_W * SHOW_H * scale * scale * 5.34);
    this.buf.setUsage(THREE.DynamicDrawUsage);
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, -0.5, 0, 0.5, -0.5, 0, 0.5, 0.5, 0, -0.5, 0.5, 0]), 3)); this.geo.setIndex([0, 1, 2, 0, 2, 3]);
    ['iBox', 'iTurn', 'iCell', 'iInk'].forEach((n, k) => this.geo.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, k * 4)));
    const m = new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, depthTest: false, depthWrite: false, transparent: true, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, side: THREE.DoubleSide, uniforms: { uInk: { value: ink } },
      vertexShader: /* glsl */`precision highp float; in vec3 position; in vec4 iBox, iTurn, iCell, iInk; out vec2 vP; out vec2 vC; flat out vec4 vInk; flat out vec4 vBox;
        void main() { vec2 e = iCell.z > 0.0 ? vec2(0.0) : vec2(1.5); vec2 p = position.xy * (iBox.zw + e); vP = p; vC = mix(iCell.xy, iCell.zw, position.xy + 0.5); vInk = iInk; vBox = vec4(iBox.zw * 0.5, iTurn.z, iCell.z);
          vec2 q = iBox.xy + vec2(p.x * iTurn.x - p.y * iTurn.y, p.x * iTurn.y + p.y * iTurn.x); gl_Position = vec4(q.x / ${SHOW_W}.0 * 2.0 - 1.0, q.y / ${SHOW_H}.0 * 2.0 - 1.0, 0.0, 1.0); }`,
      fragmentShader: /* glsl */`precision highp float; uniform sampler2D uInk; in vec2 vP; in vec2 vC; flat in vec4 vInk; flat in vec4 vBox; out vec4 o;
        void main() { float a; if (vBox.w > 0.0) a = texture(uInk, vC).r; else { vec2 q = abs(vP) - vBox.xy + vBox.z; a = clamp(0.5 - (length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - vBox.z) / max(fwidth(vP.x), fwidth(vP.y)), 0.0, 1.0); } o = vec4(vInk.rgb, vInk.a * a); }` });
    const q = new THREE.Mesh(this.geo, m); q.frustumCulled = false; this.scene.add(q); this.scene.matrixWorldAutoUpdate = false;
  }
  draw(list: Float32Array, n: number): void {
    n = Math.min(n, 1400); (this.buf.array as Float32Array).set(list.subarray(0, n * 16)); this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, n * 16); this.buf.needsUpdate = true; this.geo.instanceCount = n;
    const r = this.renderer, was = r.getRenderTarget(), clear = r.autoClear, info = r.info.autoReset, shadow = r.shadowMap.autoUpdate;
    r.autoClear = false; r.info.autoReset = false; r.shadowMap.autoUpdate = false; r.setRenderTarget(this.target); r.render(this.scene, this.cam); r.setRenderTarget(was); r.autoClear = clear; r.info.autoReset = info; r.shadowMap.autoUpdate = shadow; this.drawn++;
  }
}

/** a train's stops for its screens */
export interface DeskLine { names: string[]; at: Float32Array; due: Float32Array }
export class PesaDesk {
  private readonly levels: { meshes: THREE.InstancedMesh[]; state: THREE.InstancedBufferAttribute; n: number }[] = [];
  live!: K.LiveDesk; private wide!: Float32Array; private show!: Show; private moved!: THREE.DataTexture;
  private readonly cab = new THREE.Vector3(0, 0.8, 0.5);
  private wait = 0; private count = 0; private seen = false;
  triangles: number[] = [];
  /** `near`: the ends (m) of its full and its plain model */
  constructor(private readonly scene: THREE.Scene, private readonly shared: SharedUniforms, private readonly renderer: THREE.WebGLRenderer, readonly near: readonly [number, number], private readonly sharp: number, private readonly aniso: number, private line: DeskLine) {}
  /** other stops than it was made with (the line has been drawn anew) */
  stops(line: DeskLine): void { this.line = line; if (!this.live) return; this.live.free(); this.live = new K.LiveDesk(this.wide, line.names.join('\n'), line.at, line.due); this.wait = 0; }

  /** the kernel must have been started (`init` of wasm/train) */
  build(parts: [PesaPart, PesaPart][], cap: number, layer: number | null, reflect?: (m: THREE.MeshStandardMaterial) => void): void {
    const ink = inkTexture(this.aniso); this.wide = ink.wide;
    this.live = new K.LiveDesk(ink.wide, this.line.names.join('\n'), this.line.at, this.line.due); this.count = this.live.count();
    this.show = new Show(this.renderer, ink.map, this.sharp, this.aniso);
    const data = (a: Float32Array, w: number, h: number): THREE.DataTexture => { const t = new THREE.DataTexture(a, w, h, THREE.RGBAFormat, THREE.FloatType); t.needsUpdate = true; return t; };
    this.moved = data(new Float32Array(this.count * 8), this.count, 2);
    const u = { uParts: { value: data(this.live.table(), this.count * 2, 1) }, uMoved: { value: this.moved }, uInk: { value: ink.map }, uShow: { value: this.show.target.texture }, uCab: { value: this.cab } };
    const solid = material(this.shared, u, false), over = material(this.shared, u, true);
    reflect?.(solid); reflect?.(over);
    parts.forEach((pair, l) => {
      const state = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); state.setUsage(THREE.DynamicDrawUsage);
      this.triangles.push(pair.reduce((n, p) => n + p.index.length / 3, 0));
      const meshes = pair.map((p, k) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute('position', new THREE.BufferAttribute(p.places, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.normals, 4, true)); g.setAttribute('aP', new THREE.BufferAttribute(p.paint, 4)); g.setAttribute('iState', state); g.setIndex(new THREE.BufferAttribute(p.index, 1));
        memory.add('trains', p.places.byteLength + p.normals.byteLength + p.paint.byteLength + p.index.byteLength);
        const m = new THREE.InstancedMesh(g, k ? over : solid, cap);
        if (layer !== null) m.layers.set(layer);
        m.name = `traindesk_${l}${k}`; m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); m.count = 0; m.visible = false; m.receiveShadow = !k; m.boundingSphere = new THREE.Sphere(); if (k) m.renderOrder = 1;
        this.scene.add(m); return m;
      });
      this.levels.push({ meshes, state, n: 0 });
    });
    this.dead(); 
  }
  private dead(): void { const M = this.live, none = new Float32Array(40), c = new Float32Array(29); c[0] = -1; (this.moved.image.data as unknown as Float32Array).set(floats(M.state(none, c, -1), this.count * 4), this.count * 4); this.moved.needsUpdate = true; }

  begin(): void { for (const l of this.levels) l.n = 0; this.seen = false; }
  /** a cab `d` metres off, its desk alive or dark */
  put(m: THREE.Matrix4, d: number, alive: boolean, cabL = 0, cabR = 0, inner = 0): void {
    const l = d < this.near[0] ? 0 : d < this.near[1] ? 1 : -1;
    if (l < 0 || !this.levels[l]) return;
    const q = this.levels[l]; if (q.n >= q.state.count) return;
    for (const x of q.meshes) { x.setMatrixAt(q.n, m); x.boundingSphere!.center.set(19.6, 2.3, 0).applyMatrix4(m); x.boundingSphere!.radius = q.n ? 60 : 2; }
    q.state.setXYZW(q.n++, alive ? 1 : 0, cabL, cabR, inner); this.seen ||= alive;
  }
  end(): void { for (const q of this.levels) { if (q.n) q.state.needsUpdate = true; for (const m of q.meshes) { m.count = q.n; m.visible = q.n > 0; if (q.n) m.instanceMatrix.needsUpdate = true; } } }

  /** its parts and screens from the driving's block (drive.rs `out`), its controls, and the control under the hand (-1: none) */
  update(block: Float32Array, controls: Float32Array, under: number, dt: number): void {
    this.cab.set(block[28] > 0.5 && controls[19] > 0.5 ? 1 : 0, block[28] > 0.5 ? 0.12 + 0.88 * controls[21] : 0, 0.8);
    if (!this.seen) return;
    (this.moved.image.data as unknown as Float32Array).set(floats(this.live.state(block, controls, under), this.count * 4)); this.moved.needsUpdate = true;
    this.wait -= dt;
    if (this.wait > 0) return;
    this.wait = 1 / 12;
    const n = this.live.screens(block, controls);
    if (n) this.show.draw(floats(this.live.screens_ptr(), n * 16), n);
  }
  /** the times it is due at its stops (they turn round with the train) */
  due(t: Float32Array): void { this.live.set_due(t); this.wait = 0; }
  stats(): { triangles: number[]; drawn: number[]; screens: number } { return { triangles: this.triangles, drawn: this.levels.map((l) => l.n), screens: this.show?.drawn ?? 0 }; }
}
let heap: Float32Array | null = null, kernel: WebAssembly.Memory | null = null;
export function useTrain(m: WebAssembly.Memory): void { kernel = m; }
/** numbers where the kernel keeps them (looked up anew when its memory has grown) */
export function floats(p: number, n: number): Float32Array { if (!heap || heap.buffer !== kernel!.buffer) heap = new Float32Array(kernel!.buffer); return heap.subarray(p >> 2, (p >> 2) + n); }
