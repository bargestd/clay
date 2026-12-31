// The saloon of the Pesa Link, drawn (docs/research/train, step 3; Kobina, 29 Dec 2026: "build the saloon with my seats"). Its shell, where his two seats stand,
// the light every corner of them stands in and the maps that stop the sun are made in Rust (wasm/accra-train saloon.rs); here are its paints, the seats' material
// with their own pictures (tools/train/seatpack.py), and the signs.
//
// Cost: nothing past a car's second level. Near: a car's shell two draws (solid; glass and signs), or one further off; the seats a draw for each of the two
// kinds at each level in view, both cars' together. Which seats are in view and at which level is picked in Rust each frame (at most 56 a train). The sun through
// the windows is worked out a pixel from two small maps, only where the sun strikes. One 1024 x 1024 picture of signs, drawn once.
import * as THREE from 'three';
import { memory } from '../stream/memory';
import { loadKtx2 } from '../render/ktx2';
import { wearNoiseTexture } from '../render/wearNoise';
import type { SharedUniforms } from '../render/materials';
import { pesaPack } from './pesa';
import type { PesaPart, SaloonModels } from '../workers/pesa.worker';
import * as K from '../wasm/train/accra_train.js';
import { floats, PAINT as CAB } from './pesaDesk';

// the cab's paints, then the saloon's own (saloon.rs `own`): rack, heater's grille, pierced ceiling, the ducts' gloss, ceiling, folds of the gangway, rail, glass, signs, display
const PAINT: [number, number, number][] = [...CAB,
  [0x5c6268, 0.45, 0.2], [0x8f9496, 0.42, 0.6], [0xcfcfc9, 0.6, 0], [0xc3c7ca, 0.16, 0], [0xd8d8d2, 0.55, 0], [0x1d1f21, 0.8, 0], [0xe3ad12, 0.3, 0], [0x15120f, 0.05, 0], [0xffffff, 0.45, 0], [0x050505, 0.3, 0],
  [0x2f4a38, 0.3, 0], [0x5a1a08, 0.22, 0], [0xb9bfc1, 0.06, 0.2]];      // (a door's button, the lamp over a doorway, the mirror)
const MASK_W = 576, MASK_H = 88, TOPS_W = 728, TOPS_H = 112;

/** the signs (saloon.rs `cell`): the way out each way; no smoking, seats kept, the toilet, the camera, the extinguisher, the alarm in squares of 32; the line's plan; over the doors; a notice */
function signs(names: string[], aniso: number): THREE.CanvasTexture {
  const c = document.createElement('canvas'), U = 4; c.width = c.height = 256 * U;
  const g = c.getContext('2d')!, font = (w: number, px: number): string => `${w} ${px}px "Helvetica Neue", Arial, sans-serif`;
  const plate = (x: number, y: number, w: number, h: number, fill: string, edge = '#fff'): void => { g.fillStyle = edge; g.fillRect(x * U, y * U, w * U, h * U); g.fillStyle = fill; g.fillRect((x + 1) * U, (y + 1) * U, (w - 2) * U, (h - 2) * U); };
  const at = (x: number, y: number, f: () => void): void => { g.save(); g.translate(x * U, y * U); g.scale(U, U); g.fillStyle = g.strokeStyle = '#fff'; g.lineCap = g.lineJoin = 'round'; f(); g.restore(); };
  const P = (d: string, w = 0): void => { const p = new Path2D(d); if (w) { g.lineWidth = w; g.stroke(p); } else g.fill(p); };
  const man = 'M0 -9.5a2 2 0 1 0 .01 0M-3 -4.5L1.5 -5L4 -1L7 -1.5M1 -5L-1 1L3.5 3.5L2.5 9M-1 1L-3 5L-7.5 5.5M-3 -4.5L-5 -.5';
  for (const [x, s] of [[0, 1], [64, -1]]) { plate(x, 0, 64, 32, '#0c8a4a'); at(x + 32, 16, () => { g.scale(s, 1); P('M4 -4H15V-10L27 0L15 10V4H4Z'); g.translate(-14, 1); P(man, 2.4); }); }
  const square = (k: number, fill: string, f: () => void): void => { plate(k * 32, 32, 32, 32, fill); at(k * 32 + 16, 48, f); };
  square(0, '#fff', () => { g.strokeStyle = '#c01818'; P('M0 -11A11 11 0 1 0 .01 -11M-7.8 -7.8L7.8 7.8', 2.6); g.fillStyle = '#141414'; g.fillRect(-7, -1.2, 11, 2.6); });
  square(1, '#1b4fa0', () => { P('M-2 -9a2.2 2.2 0 1 0 .01 0M-3 -4V4H3L6 10M-3 -1H4', 2.8); P('M8 -8V8', 1.8); });
  square(2, '#1b4fa0', () => { g.font = font(700, 15); g.textAlign = 'center'; g.fillText('WC', 0, 5.5); });
  square(3, '#e7b715', () => { g.fillStyle = '#141414'; P('M-9 -4L6 -8L8 -1L-7 3ZM-3 2L-1 9H-8V7H-3Z'); });
  square(4, '#e7b715', () => { g.fillStyle = '#141414'; P('M-10 -6H3V6H-10ZM4 -2L10 -6V6L4 2Z'); });
  square(5, '#b3161a', () => { P('M-4 -5H4V11H-4ZM-2 -10H2V-6H-2Z'); P('M2 -8L8 -10M-3 -8Q-9 -7 -8 3', 1.6); });
  square(6, '#0c8a4a', () => { P('M-4 -4V-10M-1 -4V-11M2 -4V-10.5M5 -3V-8M-4 -4Q-9 -3 -7 1L-3 8H4L6 2V-3', 2.6); });
  // the line's plan, tall; then long, to go over the doors
  plate(0, 64, 64, 96, '#f3f3ee', '#2a2d30'); at(0, 64, () => { g.fillStyle = '#0a7a4c'; g.fillRect(1, 1, 62, 12); g.fillStyle = '#fff'; g.font = font(700, 6.5); g.textAlign = 'left'; g.fillText('Tema – Adome', 5, 9.5);
    names.forEach((n, k) => { const y = 21 + (k * 68) / Math.max(1, names.length - 1); g.strokeStyle = '#0a7a4c'; if (k) P(`M10 ${y}V${y - 68 / Math.max(1, names.length - 1)}`, 2.4); }); names.forEach((n, k) => { const y = 21 + (k * 68) / Math.max(1, names.length - 1); g.fillStyle = '#fff'; g.strokeStyle = '#0a7a4c'; g.beginPath(); g.arc(10, y, 2.4, 0, 7); g.fill(); g.lineWidth = 1.4; g.stroke(); g.fillStyle = '#17191c'; g.font = font(600, 5.4); g.fillText(n, 17, y + 1.9, 44); }); });
  plate(64, 64, 191, 48, '#f3f3ee', '#2a2d30'); at(64, 64, () => { const n = names.length, x = (k: number): number => 16 + (k * 159) / Math.max(1, n - 1); g.strokeStyle = '#0a7a4c'; P(`M${x(0)} 30H${x(n - 1)}`, 5); g.textAlign = 'center';
    names.forEach((t, k) => { g.fillStyle = '#fff'; g.strokeStyle = '#17191c'; g.beginPath(); g.arc(x(k), 30, 4.6, 0, 7); g.fill(); g.lineWidth = 2; g.stroke(); g.fillStyle = '#17191c'; g.font = font(600, 8.4); g.textAlign = k === 0 ? 'left' : k === n - 1 ? 'right' : 'center'; g.fillText(t, k === 0 ? 6 : k === n - 1 ? 185 : x(k), k & 1 ? 45 : 18, (159 / Math.max(1, n - 1)) * 1.8); }); });
  plate(64, 112, 96, 48, '#e7b715', '#141414'); at(64, 112, () => { g.fillStyle = '#141414'; g.textAlign = 'center'; g.font = font(700, 9); g.fillText('KEEP THE DOORWAY', 48, 16, 86); g.fillText('CLEAR', 48, 27); g.font = font(500, 6.4); g.fillText('Hold the rail while the train moves', 48, 39, 86); });
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; memory.add('trains', 1024 * 1024 * 5.34);
  return t;
}

const VERT = /* glsl */`
varying vec3 vAt; varying vec3 vNc; varying vec2 vLit; flat varying vec3 vCarX; flat varying vec3 vCarZ; flat varying vec4 vCar;      // (the car: which, its lights, its doors)
flat varying float vBits;
#ifdef SEAT
  attribute vec2 aUv; attribute vec4 iSeat; attribute vec4 iAt; uniform sampler2D uSeatL; uniform int uBase; varying vec2 vUvS;
#else
  attribute vec4 aP; attribute vec4 iState; varying vec2 vUvP; flat varying int vId;
  vec2 saTurn(vec2 q) { float a = 1.57 * smoothstep(0.0, 1.0, mod(iState.z, 128.0) / 127.0), c = cos(a), s = sin(a); return vec2(q.x * c + q.y * s, q.y * c - q.x * s); }      // (the cab's door: doors.rs HINGE)
#endif`;
const VERT_AT = /* glsl */`
  mat4 saM = modelMatrix * instanceMatrix; vBits = 0.0;
  #ifdef SEAT
    vCar = vec4(iSeat.z, iSeat.w, fract(iAt.w), floor(iAt.w) / 1000.0); vAt = iAt.xyz + vec3(iSeat.y, 1.0, iSeat.y) * position; vNc = vec3(iSeat.y, 1.0, iSeat.y) * normal; vUvS = aUv;
    vec2 saL = texelFetch(uSeatL, ivec2(uBase + gl_VertexID, int(iSeat.x + 0.5)), 0).rg; vLit = saL * saL; vCarX = normalize(saM[0].xyz) * iSeat.y; vCarZ = normalize(saM[2].xyz) * iSeat.y;
    vec3 transformed = position;
  #else
    vId = int(aP.x + 0.5); vCar = vec4(mod(iState.w, 2.0), mod(floor(iState.w / 8.0), 2.0), iState.xy); vUvP = aP.zw; vBits = mod(iState.w, 256.0); vLit = vId == 51 || vId == 52 ? vec2(aP.y * aP.y / 65025.0, 0.35) : aP.zw * aP.zw / 65025.0;
    vec3 transformed = position; vec3 saNc = normal.xyz; bool saPic = vId == 51 || vId == 52;
    if (saPic) { } else if (aP.y > 3.5) transformed.x -= 0.86 * smoothstep(0.0, 1.0, floor(iState.z / 128.0) / 127.0);        // (the toilet's leaf, into its wall)
    else if (aP.y > 2.5) { vec2 q = saTurn(vec2(position.x - 18.03, 0.322 - position.z)); transformed.x = q.x + 18.03; transformed.z = 0.322 - q.y; q = saTurn(vec2(normal.x, -normal.z)); saNc.x = q.x; saNc.z = -q.y; }
    else if (aP.y > 0.5) { float d = position.z < 0.0 ? iState.x : iState.y; transformed.z += sign(position.z) * 0.085 * smoothstep(0.0, 0.25, d); transformed.x += (aP.y < 1.5 ? 0.68 : -0.68) * smoothstep(0.2, 1.0, d); }
    vAt = transformed; vNc = saNc; vCarX = normalize(saM[0].xyz); vCarZ = normalize(saM[2].xyz);
  #endif`;
const FRAG = /* glsl */`
varying vec3 vAt; varying vec3 vNc; varying vec2 vLit; flat varying vec3 vCarX; flat varying vec3 vCarZ; flat varying vec4 vCar; flat varying float vBits;
uniform sampler2D uTrNoise; uniform sampler2D uMask; uniform sampler2D uTops; uniform float uNight; uniform float uEye;
#ifdef SEAT
  varying vec2 vUvS; uniform sampler2D uCol; uniform sampler2D uNrm;
#else
  varying vec2 vUvP; flat varying int vId; uniform vec4 uPaint[${PAINT.length}]; uniform float uMetal[${PAINT.length}]; uniform sampler2D uSigns; uniform sampler2D uMarks;
#endif
vec3 saGlow; float saRough, saMetal; vec3 trShift = vec3(0.0);
// how much of the sun reaches a place in the saloon: through a pane, a door's slot or a door that stands open, past the seats, the toilet and the cupboards
float saSun(vec3 o, vec3 s) {
  if (abs(s.z) < 1e-3) return 0.0;
  float t = (sign(s.z) * 1.40 - o.z) / s.z; if (t < 0.0) return 0.0;
  vec3 p = o + s * t; if (p.x < 0.3 || p.x > 17.9 || p.y < 0.52 || p.y > 3.28) return 0.0;
  float w = 0.003 + 0.006 * t, d = s.z < 0.0 ? vCar.z : vCar.w; vec2 m = (textureLod(uMask, vec2(p.x / 18.2, (clamp((p.y - 0.5) / 2.8, 0.006, 0.994) + vCar.x * 2.0 + (s.z < 0.0 ? 0.0 : 1.0)) * 0.25), 0.0).rg - 0.5) * 0.32;
  float lit = 0.42 * max(smoothstep(w, -w, m.r), smoothstep(w, -w, m.g) * step(d, 0.02));
  if (d > 0.02) lit = max(lit, smoothstep(w, -w, max(abs(p.x - 9.38) - 0.68 * smoothstep(0.2, 1.0, d), max(0.62 - p.y, p.y - 3.0))));
  if (lit < 0.004) return 0.0;
  if (vCar.x > 0.5 && o.z < 0.12 && s.z > 0.0) { float a = o.x + s.x * max(0.0, (0.12 - o.z) / s.z); if (a > 3.96 && a < 6.80) return 0.0; }        // (the red car's toilet, to the ceiling)
  float far = min(t, max(0.05, 2.42 - o.y) / max(s.y, 0.05));
  int n = clamp(int(far / 0.05) + 1, 6, 32);        // (a step at least every 5 cm of a short way, 32 at most)
  for (int k = 0; k < 32; k++) { if (k >= n) break; float a = (float(k) + 0.4) / float(n); vec3 q = o + s * far * a; float z = textureLod(uTops, vec2(q.x / 18.2, (clamp((1.4 - q.z) / 2.8, 0.01, 0.99) + vCar.x) * 0.5), 1.0 + 2.0 * a).r * 3.1 + 0.5; lit *= smoothstep(0.045, -0.045, z - q.y); if (lit < 0.004) return 0.0; }
  return lit;
}`;

type Uni = Record<string, THREE.IUniform>;
function material(shared: SharedUniforms, u: Uni, kind: 'shell' | 'over' | 'seat', base?: { value: number }): THREE.MeshStandardMaterial {
  const over = kind === 'over', seat = kind === 'seat', m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 1, transparent: over, depthWrite: !over });
  if (over) m.premultipliedAlpha = true;
  const col = new THREE.Color(), paint = PAINT.map(([h, r]) => { col.setHex(h); return new THREE.Vector4(col.r, col.g, col.b, r); });
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u, seat ? { uBase: base } : { uPaint: { value: paint }, uMetal: { value: PAINT.map((p) => p[2]) } }, { uTrNoise: { value: wearNoiseTexture() }, uNight: shared.uNight });
    sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>\n${VERT}`).replace('#include <beginnormal_vertex>', seat ? '#include <beginnormal_vertex>' : '#include <beginnormal_vertex>\nif (aP.y > 2.5 && aP.y < 3.5 && aP.x < 50.5) { vec2 q = saTurn(vec2(normal.x, -normal.z)); objectNormal.x = q.x; objectNormal.z = -q.y; }').replace('#include <begin_vertex>', VERT_AT);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\n${FRAG}`)
      .replace('#include <color_fragment>', seat ? /* glsl */`
        vec4 saC = texture2D(uCol, vUvS); vec3 saN = texture2D(uNrm, vUvS).rgb; float saG = textureLod(uTrNoise, vAt.xz * 0.9 + vAt.y * 0.37, 0.0).g;
        saRough = saC.a; saMetal = saN.b * 0.8; saGlow = vec3(0.0); diffuseColor.rgb = saC.rgb * (0.90 + 0.16 * saG);` : over ? /* glsl */`
        saGlow = vec3(0.0); saRough = vId == 50 ? 0.05 : 0.5; saMetal = 0.0;
        if (vId == 50) { diffuseColor.rgb = uPaint[vId].rgb; diffuseColor.a = 0.24; } else { diffuseColor.rgb = texture2D(uSigns, vUvP / 256.0).rgb; diffuseColor.a = 1.0; }` : /* glsl */`
        vec3 saC = uPaint[vId].rgb; saGlow = vec3(0.0); saRough = uPaint[vId].a; saMetal = uMetal[vId];
        vec3 na = abs(vNc); vec4 g = textureLod(uTrNoise, (na.y > na.x && na.y > na.z ? vAt.xz : na.x > na.z ? vAt.zy + 0.37 : vAt.xy + 0.71) * 0.55, 1.2); float on = vCar.y;
        if (vId == 29 || vId == 34) { // the lining: rubbed and handled low down, its panels' joints
          float z = vAt.y - (vAt.x > 10.9 ? 1.12 : vAt.x > 3.0 ? 0.62 : 1.0); saC *= 0.95 + 0.07 * g.r; saC = mix(saC, vec3(0.30, 0.25, 0.19), 0.16 * smoothstep(0.35, 0.95, g.g) * smoothstep(1.3, 0.0, z)); saRough += 0.14 * (g.b - 0.5);
          if (vId == 29 && abs(vNc.z) > 0.5) { vec4 a = abs(vAt.xxxx - vec4(12.545, 14.357, 16.143, 5.10)), b = abs(vAt.xxxx - vec4(6.93, 3.13, 0.98, 10.96)); a = min(a, b); float d = min(min(a.x, a.y), min(a.z, a.w)), w = max(fwidth(vAt.x), 0.0006); saC *= 1.0 - 0.7 * smoothstep(0.0016 + w, 0.0016, d) * min(1.0, 0.0032 / w); }
        } else if (vId == 33) { // the floor: hard rubber with pale and dark flecks; laterite carried in from the doors, a trodden way down the middle
          vec4 h = texture2D(uTrNoise, vAt.xz * 7.0), i = texture2D(uTrNoise, vAt.zx * 11.3 + 0.3); float f = smoothstep(0.012, 0.003, fwidth(vAt.x));
          saC *= 0.60 * (0.90 + 0.2 * h.r); saC += f * (vec3(0.16) * smoothstep(0.71, 0.76, i.g) - 0.05 * smoothstep(0.70, 0.76, h.b)); float mud = g.g * (0.10 + 0.45 * smoothstep(3.4, 0.4, abs(vAt.x - 9.38))) + 0.10 * smoothstep(0.9, 1.35, abs(vAt.z)); saC = mix(saC, vec3(0.21, 0.13, 0.08), 0.6 * mud); saRough = 0.52 + 0.3 * g.r;
        } else if (vId == 38) { float s = fract((vAt.z + vAt.x) * 6.0), e = fwidth(vAt.z) * 6.0 + 1e-4; saC = mix(vec3(0.02), saC, smoothstep(0.0, e, s - 0.02) * smoothstep(0.52 + e, 0.52, s)) * (0.7 + 0.3 * g.r);
        } else if (vId == 43) { // the racks' sheet: slots in rows, set over by half every other one; the lit ceiling seen through them
          vec2 q = vec2(vAt.x / 0.105, vAt.z / 0.030); q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = abs(fract(q) - 0.5) * vec2(0.105, 0.030); float w = fwidth(vAt.x) + fwidth(vAt.z), h = smoothstep(w, -w, length(max(f - vec2(0.030, 0.0), 0.0)) - 0.0075) * step(1.02, abs(vAt.z)) * step(abs(vAt.z), 1.26); h = mix(h, 0.36, smoothstep(0.012, 0.035, w));
          saC = mix(saC, vNc.y < 0.0 ? vec3(0.52, 0.51, 0.48) : vec3(0.03), h); saMetal *= 1.0 - h; saRough = mix(saRough, 0.9, h);
        } else if (vId == 44) { float q = vAt.x / 0.015, w = fwidth(q), h = smoothstep(0.30 + w, 0.30 - w, abs(fract(q) - 0.5)); h = mix(h, 0.6, smoothstep(0.4, 0.9, w)); saC *= 1.0 - 0.85 * h; saMetal *= 1.0 - h; saRough = mix(saRough, 0.9, h);
        } else if (vId == 45) { vec2 q = vec2(vAt.x, vAt.z * 1.01) / 0.015; q.x += 0.5 * mod(floor(q.y), 2.0); vec2 f = fract(q) - 0.5; float w = fwidth(q.x) + fwidth(q.y), h = smoothstep(0.27 + w, 0.27 - w, length(f)) * step(0.10, abs(mod(vAt.x - 0.4, 0.95) - 0.475) - 0.0); h = mix(h, 0.2, smoothstep(0.5, 1.2, w)); saC *= 1.0 - 0.8 * h; }
        if (vId >= 45 && vId <= 47) { float x = abs(mod(vAt.x - 0.4 + 0.95, 1.9) - 0.95), w = max(fwidth(vAt.x), 0.0006); saC *= 1.0 - 0.65 * smoothstep(0.0016 + w, 0.0016, x) * min(1.0, 0.0032 / w); saC *= 0.96 + 0.05 * g.r; }
        if (vId == 36) saGlow = on * vec3(1.0, 0.92, 0.80) * mix(2.6, 1.9, uNight);
        if (vId == 53) saGlow = vec3(0.10, 1.0, 0.25) * (mod(floor(vBits / (vAt.z < 0.0 ? 16.0 : 32.0)), 2.0) > 0.5 ? mix(1.6, 1.1, uNight) : 0.0);
        if (vId == 54) saGlow = vec3(1.0, 0.16, 0.02) * (mod(floor(vBits / (vAt.z < 0.0 ? 64.0 : 128.0)), 2.0) > 0.5 ? 4.0 : 0.0);
        if (vId == 52) { vec3 t = texture2D(uMarks, vUvP / vec2(256.0, 128.0)).rgb; saC = vec3(0.004); saGlow = on * vec3(1.0, 0.42, 0.05) * smoothstep(0.02, 0.6, t.g) * mix(1.6, 0.9, uNight); }
        diffuseColor.rgb = saC;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(saRough, 0.03, 1.0);').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = saMetal;')
      .replace('#include <normal_fragment_maps>', seat ? /* glsl */`
        #ifndef PLAIN
        { // (baked with the green the other way up: wasm/remesh-core source.rs tangents)
          vec2 n = (saN.rg * 2.0 - 1.0) * vec2(1.0, -1.0); vec3 q0 = dFdx(-vViewPosition), q1 = dFdy(-vViewPosition); vec2 s0 = dFdx(vUvS), s1 = dFdy(vUvS); vec3 a = cross(q1, normal), b = cross(normal, q0), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float d = max(dot(T, T), dot(B, B)), k = d == 0.0 ? 0.0 : inversesqrt(d);
          normal = normalize(T * n.x * k + B * n.y * k + normal * sqrt(max(0.05, 1.0 - dot(n, n)))); }
        #endif` : over ? '' : /* glsl */`
        if ((vId == 29 || vId == 34 || vId == 33) && fwidth(vAt.x) + fwidth(vAt.z) < 0.006) { vec2 q = vec2(vAt.x + vAt.y * 0.7, vAt.z + vAt.y * 0.4); vec2 r = mat2(0.8, 0.6, -0.6, 0.8) * q * 31.7; q *= 23.0;
          vec3 a = texture2D(uTrNoise, q).rgb - texture2D(uTrNoise, q, 3.0).rgb, b = texture2D(uTrNoise, r).rgb - texture2D(uTrNoise, r, 3.0).rgb; normal = normalize(normal + 0.045 * (a + b)); }`)
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\ntotalEmissiveRadiance += saGlow + diffuseColor.rgb * (1.0 - 0.55 * saMetal) * vCar.y * vec3(1.0, 0.93, 0.82) * vLit.y * mix(1.05 * uEye, 1.9, uNight);')
      // (the car's own shadow is asked for outside it, nine metres toward the sun: what stands round the train still shades the saloon)
      .replace('#include <shadowmap_pars_fragment>', THREE.ShaderChunk.shadowmap_pars_fragment.replace(/vSunShadowWorldPosition\.xyz/g, '( vSunShadowWorldPosition.xyz + trShift )'))
      .replace('#include <lights_fragment_begin>', /* glsl */`
        // (the lit presets' sun is three's SunLight, the others' a DirectionalLight)
        #if NUM_SUN_LIGHTS > 0
          #define SA_SUN sunLights[0].direction
        #elif NUM_DIR_LIGHTS > 0
          #define SA_SUN directionalLights[0].direction
        #endif
        #ifdef SA_SUN
          vec3 saW = (vec4(SA_SUN, 0.0) * viewMatrix).xyz; trShift = saW * 9.0;
        #endif
        #include <lights_fragment_begin>
        #ifdef SA_SUN
        { vec3 s = vec3(dot(saW, vCarX), dot(saW, cross(vCarZ, vCarX)), dot(saW, vCarZ)); float a = dot(reflectedLight.directDiffuse + reflectedLight.directSpecular, vec3(1.0)) > 1e-5 ? saSun(vAt + normalize(vNc) * 0.05, s) : 0.0; reflectedLight.directDiffuse *= a; reflectedLight.directSpecular *= a; }
        #endif`)
      .replace('#include <lights_physical_fragment>', `#include <lights_physical_fragment>\n${over ? 'if (vId == 50) { material.diffuseColor *= 0.0; material.diffuseContribution *= 0.0; }' : ''}`)
      .replace('#include <aomap_fragment>', over ? 'reflectedLight.indirectDiffuse *= vLit.x * 3.0; reflectedLight.indirectSpecular *= 0.35;' : /* glsl */`
        #if NUM_SUN_LIGHTS > 0
          float saOpen = vLit.x * 6.4 * uEye;
        #else
          float saOpen = vLit.x * 3.0 * uEye;        // (Low and Medium: their plain sky light is stronger, and nothing after it draws the picture together)
        #endif
        reflectedLight.indirectDiffuse *= saOpen; reflectedLight.indirectSpecular *= min(saOpen * 0.4, 1.0) * 0.6;        // (what a smooth thing mirrors in here is mostly the room, not the sky)
        // (between pale walls light has met them more than once, and lost most of the sky's blue and the ground's red)
        { const vec3 L = vec3(0.2126, 0.7152, 0.0722); reflectedLight.indirectDiffuse = mix(reflectedLight.indirectDiffuse, diffuseColor.rgb * dot(reflectedLight.indirectDiffuse, L) / max(dot(diffuseColor.rgb, L), 1e-4), 0.93); reflectedLight.indirectSpecular = mix(reflectedLight.indirectSpecular, vec3(dot(reflectedLight.indirectSpecular, L)), 0.9); }`)
      .replace('#include <premultiplied_alpha_fragment>', '');
  };
  m.defines = { ...m.defines, HERO_PROBE: '', ...(seat ? { SEAT: '' } : {}) };
  m.customProgramCacheKey = () => `pesa-saloon-${kind}`;
  return m;
}

/** each level's end: a car's whole shell (then its plain one, as far as the car is drawn with its glass); the seats near, middle, far (m) */
export interface SaloonReach { shell: number; seats: [number, number, number]; full: boolean }
/** as the preset has it (Quality.trainSaloon) */
export const saloonReach = (q: { trainSaloon: number[] }): SaloonReach => { const [shell, a, b, c, full] = q.trainSaloon; return { shell, seats: [a, b, c], full: full > 0 }; };
interface Seats { mesh: THREE.InstancedMesh; state: THREE.InstancedInterleavedBuffer }
export class PesaSaloon {
  private readonly shells: { solid: THREE.InstancedMesh; over: THREE.InstancedMesh | null; state: THREE.InstancedBufferAttribute; n: number }[] = [];      // (green near, green plain, red near, red plain)
  private readonly seats: Seats[] = [];
  private readonly pick = new K.SeatPick(); private readonly frustum = new THREE.Frustum(); private readonly pv = new THREE.Matrix4();
  /** how far the eye has opened for the saloon's light: whole inside; a third by day from outside, where the panes look dark */
  readonly eye = { value: 1 }; private readonly at = new THREE.Vector3(); private near = 9;
  triangles: Record<string, number[]> = {}; ms = 0;
  /** not drawn (to measure what it costs) */
  off = false;
  constructor(private readonly scene: THREE.Scene, private readonly shared: SharedUniforms, private readonly renderer: THREE.WebGLRenderer, readonly reach: SaloonReach, private readonly aniso: number, private names: string[]) {}
  private route: { value: THREE.Texture } | null = null;
  /** other stops on its maps than it was made with */
  stops(names: string[]): void { this.names = names; if (this.route) { this.route.value.dispose(); this.route.value = signs(names, this.aniso); } }

  /** the kernel must have been started (`init` of wasm/train, `useTrain`) */
  async load(cap: number, marks: THREE.Texture, layer: number | null, reflect?: (m: THREE.MeshStandardMaterial) => void): Promise<void> {
    const root = `${import.meta.env.BASE_URL}textures/`, tag = this.reach.full ? '' : '_half';
    const w = new Worker(new URL('../workers/pesa.worker.ts', import.meta.url), { type: 'module', name: 'pesa-saloon' });
    const made = new Promise<SaloonModels>((ok, no) => { w.onmessage = (e: MessageEvent<SaloonModels | { error: string }>) => ('error' in e.data ? no(new Error(e.data.error)) : ok(e.data)); w.onerror = (e) => no(new Error(e.message)); w.postMessage({ saloon: new URL(`${root}seats.bin`, location.href).href, pack: pesaPack.url('-saloon') }); });
    const [d, tex] = await Promise.all([made, loadKtx2(this.renderer, [`${root}seats_color${tag}.ktx2`, `${root}seats_normal${tag}.ktx2`], { color: [true, false], aniso: this.aniso })]);
    w.terminate(); this.ms = d.ms; memory.add('trains', tex.gpuBytes);
    const data = (a: Uint8Array, wide: number, high: number, two: boolean, linear: boolean): THREE.DataTexture => { const t = new THREE.DataTexture(a, wide, high, two ? THREE.RGFormat : THREE.RedFormat); t.unpackAlignment = 1; if (linear) { t.magFilter = THREE.LinearFilter; t.minFilter = two ? THREE.LinearFilter : THREE.LinearMipmapLinearFilter; t.generateMipmaps = !two; } t.needsUpdate = true; memory.add('trains', a.byteLength); return t; };
    const u: Uni = { uEye: this.eye, uMask: { value: data(d.mask, MASK_W, MASK_H * 4, true, true) }, uTops: { value: data(d.tops, TOPS_W, TOPS_H * 2, false, true) }, uSigns: { value: signs(this.names, this.aniso) }, uMarks: { value: marks }, uCol: { value: tex.textures[0] }, uNrm: { value: tex.textures[1] } }; this.route = u.uSigns as { value: THREE.Texture };
    const solid = material(this.shared, u, 'shell'), over = material(this.shared, u, 'over'); reflect?.(solid); reflect?.(over);
    const put = (g: THREE.BufferGeometry, m: THREE.Material, n: number, name: string): THREE.InstancedMesh => { const x = new THREE.InstancedMesh(g, m, n); if (layer !== null) x.layers.set(layer); x.name = name; x.instanceMatrix.setUsage(THREE.DynamicDrawUsage); x.count = 0; x.visible = false; x.boundingSphere = new THREE.Sphere(); x.receiveShadow = !(m as THREE.MeshStandardMaterial).transparent; this.scene.add(x); return x; };
    d.shell.forEach((car, c) => car.forEach((pair, l) => {
      const state = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4); state.setUsage(THREE.DynamicDrawUsage); (this.triangles[c ? 'red' : 'green'] ??= []).push(pair.reduce((n, p) => n + p.index.length / 3, 0));
      const geo = (p: PesaPart): THREE.BufferGeometry => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p.places, 3)); g.setAttribute('normal', new THREE.BufferAttribute(p.normals, 4, true)); g.setAttribute('aP', new THREE.BufferAttribute(p.paint, 4)); g.setAttribute('iState', state); g.setIndex(new THREE.BufferAttribute(p.index, 1)); memory.add('trains', p.places.byteLength + p.normals.byteLength + p.paint.byteLength + p.index.byteLength); return g; };
      const a = put(geo(pair[0]), solid, cap, `trainsaloon_${c}${l}`), b = pair[1].index.length ? put(geo(pair[1]), over, cap, `trainsaloon_${c}${l}g`) : null; if (b) b.renderOrder = 1;
      this.shells.push({ solid: a, over: b, state, n: 0 });
    }));
    for (const kind of [0, 1]) {
      const n = this.pick.seats(kind), wide = d.light[kind].length / 2 / n, light = data(d.light[kind], wide, n, true, false); let base = 0;
      for (let l = 0; l < 3; l++) { const s = d.seats[kind * 3 + l], g = new THREE.BufferGeometry(), buf = new THREE.InstancedInterleavedBuffer(new Float32Array(n * cap * 8), 8); buf.setUsage(THREE.DynamicDrawUsage);
        g.setAttribute('position', new THREE.BufferAttribute(s.places, 3)); g.setAttribute('normal', new THREE.BufferAttribute(s.normals, 4, true)); g.setAttribute('aUv', new THREE.BufferAttribute(s.uvs, 2, true)); g.setIndex(new THREE.BufferAttribute(s.index, 1)); g.setAttribute('iSeat', new THREE.InterleavedBufferAttribute(buf, 4, 0)); g.setAttribute('iAt', new THREE.InterleavedBufferAttribute(buf, 4, 4));
        memory.add('trains', s.places.byteLength + s.normals.byteLength + s.uvs.byteLength + s.index.byteLength + n * cap * 96); (this.triangles[kind ? 'single' : 'bench'] ??= []).push(s.index.length / 3);
        const m = material(this.shared, { ...u, uSeatL: { value: light } }, 'seat', { value: base }); reflect?.(m); base += s.places.length / 3;
        const mesh = put(g, m, n * cap, `trainseat_${kind}${l}`); mesh.frustumCulled = false;      // (each seat has been asked for already)
        this.seats.push({ mesh, state: buf }); }
    }
  }

  begin(camera: THREE.Camera): void {
    for (const s of this.shells) s.n = 0;
    this.near = 9; this.at.setFromMatrixPosition(camera.matrixWorld);
    if (!this.seats.length) return;
    this.pick.begin(); this.frustum.setFromProjectionMatrix(this.pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse), camera.coordinateSystem, camera.reversedDepth);
    const v = floats(this.pick.planes(), 24), e = floats(this.pick.eye(), 6), c = camera.matrixWorld.elements;
    for (let k = 0; k < 6; k++) { const p = this.frustum.planes[k]; v[k * 4] = p.normal.x; v[k * 4 + 1] = p.normal.y; v[k * 4 + 2] = p.normal.z; v[k * 4 + 3] = p.constant; }
    e[0] = c[12]; e[1] = c[13]; e[2] = c[14]; e[3] = this.reach.seats[0]; e[4] = this.reach.seats[1]; e[5] = this.reach.seats[2];
  }
  /** a car (0 green, 1 red) `d` metres off, its doors and lights */
  put(m: THREE.Matrix4, car: 0 | 1, d: number, doorL: number, doorR: number, others: number, mode: number): void {
    if (this.off) return;
    { const e = m.elements, p = this.at, x = p.x - e[12], y = p.y - e[13], z = p.z - e[14]; this.near = Math.min(this.near, Math.max(Math.abs(x * e[8] + y * e[9] + z * e[10]) - 1.3, -(x * e[0] + y * e[1] + z * e[2]), x * e[0] + y * e[1] + z * e[2] - 18)); }
    const s = this.shells[car * 2 + (d < this.reach.shell ? 0 : 1)]; if (!s || s.n >= s.state.count) return;
    for (const x of [s.solid, s.over]) if (x) { x.setMatrixAt(s.n, m); x.boundingSphere!.center.set(9.1, 2.0, 0).applyMatrix4(m); x.boundingSphere!.radius = s.n ? 90 : 9.4; }
    s.state.setXYZW(s.n++, doorL, doorR, others, mode);
    floats(this.pick.matrix(), 16).set(m.elements); this.pick.car(car === 1, doorL, doorR, (mode & 8) !== 0);
  }
  end(): void {
    // from inside, the seats and then the lining come first: the skin and the ground behind them are then never shaded
    const first = this.near < 0.02; for (const q of this.seats) q.mesh.renderOrder = first ? -2 : 0; for (const x of this.shells) x.solid.renderOrder = first ? -1 : 0;
    this.eye.value = 1 - 0.68 * THREE.MathUtils.smoothstep(this.near, 0.1, 1.6);
    for (const s of this.shells) { if (s.n) s.state.needsUpdate = true; for (const x of [s.solid, s.over]) if (x) { x.count = s.n; x.visible = s.n > 0; if (s.n) x.instanceMatrix.needsUpdate = true; } }
    for (let k = 0; k < this.seats.length; k++) { const q = this.seats[k], n = this.pick.count(k); q.mesh.count = n; q.mesh.visible = n > 0; if (!n) continue;
      (q.mesh.instanceMatrix.array as Float32Array).set(floats(this.pick.places(k), n * 16)); q.mesh.instanceMatrix.needsUpdate = true; (q.state.array as Float32Array).set(floats(this.pick.states(k), n * 8)); q.state.needsUpdate = true; }
  }
  stats(): { ms: number; triangles: Record<string, number[]>; shells: number[]; seats: number[] } { return { ms: this.ms, triangles: this.triangles, shells: this.shells.map((s) => s.n), seats: this.seats.map((s) => s.mesh.count) }; }
}
