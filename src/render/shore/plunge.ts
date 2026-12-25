// A thing going into the water near the eye and coming out of it (Quality.shoreDrops; the look is docs/research/sea-shore/page/
// close.js, "water up close", which Kobina liked): the crown it throws, a thin sheet that opens in holes and draws into threads; the
// jet that comes up after it; the round drops off both, each a small lens with the scene behind it upside down, the sky on its rim
// and the sun as a point; the dome, the web that hangs and tears and the strings that slow to drips as it is lifted out; and the ring
// of each drop, which bends what is seen in the water under it.
//
// What there is of each, and where, is wasm/accra-shore plunge.rs, asked once a frame; the shapes of the sheets are worked out in the
// vertex shader from their age. The big rings go on to the sea's own water where it reads them (ripples.ts, High and Ultra).
// Round the thing the water itself moves (pools.ts).
//
// Cost: with nothing in the air and nothing dripping, one call a frame while there is a thing at all, and no pass. Else a copy of the
// frame at half its size, with its smaller copies, and three instanced draws: at most `shoreDrops` quads, 12 sheets of 5,760 triangles
// (2,400 under 600 drops) and 160 rings. (TypeScript: GPU calls and the hand-over from the kernel; the sea's level is asked of the sea.)
import * as THREE from 'three';
import type { Pass } from 'postprocessing';
import { shorePace } from '../../shore/clock';
import { built, loadShore, memoryOf } from '../../shore/kernel';
import { memory } from '../../stream/memory';
import { Pools } from './pools';
import type { RainOn } from './rainOn';
import type { Ripples } from './ripples';
import { airLight, SplashPass, type SplashLight } from './splash';

/** a thing as it goes in: half its width and half its height (m), how flat it is underneath (0..1), its mass (kg), its weight against water's, how much of that it takes on a second */
export interface PlungeKind { r: number; tall: number; flat: number; mass: number; dense: number; leak: number }
/** the states of plunge.rs */
export const FALLS = 0, IN = 1, LIFTS = 2, HELD = 3;
const [DROP, SHEET, RING, BODY, HIT, SHEETS, RINGS] = [8, 12, 8, 12, 5, 12, 160];

export const HEAD = /* glsl */ `
  uniform vec3 uSunDir, uSunCol, uSkyCol, uHor, uGround, uWhite, uEye; uniform mat4 uVP; uniform sampler2D uSeen, uWave; uniform float uPx, uSeenOn, uPace;
  float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h21(i), h21(i + vec2(1, 0)), f.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), f.x), f.y); }
  vec3 sky(vec3 d) { float s = max(dot(d, uSunDir), 0.0); return mix(uHor, mix(uSkyCol, uHor * vec3(0.32, 0.5, 0.78), 0.5), pow(max(d.y, 0.0), 0.5)) + uSunCol * (pow(s, 10.0) * 0.1 + pow(s, 90.0) * 0.3); }
  float fres(float c) { float k = sqrt(max(0.0, 0.4375 + 0.5625 * c * c)), a = (0.75 * c - k) / (0.75 * c + k), b = (c - 0.75 * k) / (c + 0.75 * k); return 0.5 * (a * a + b * b); }
`;
export const FHEAD = /* glsl */ `${HEAD}
  uniform highp sampler2D uDepth; uniform vec2 uRes, uNF;
  bool behind(float z, float by) {
  #ifdef IN_SCENE
    return false;
  #else
    float d = texture(uDepth, gl_FragCoord.xy / uRes).r; return uNF.x * uNF.y / (uNF.y - d * (uNF.y - uNF.x)) < z - by;
  #endif
  }
  vec4 done(vec4 c) {
  #ifdef TONE_MAPPING
    c.rgb = toneMapping(c.rgb);
  #endif
    return linearToOutputTexel(c);
  }
  vec2 inside(vec2 u) { u = abs(u); u = 1.0 - abs(1.0 - u); return clamp(u, 0.002, 0.998); }
  // what is seen from p along d: the frame as it was before any of this, where the way goes on in it; else the sky, or the water's own dark
  vec3 seen(vec3 p, vec3 d) {
    // (what lies outside the picture is as what lies near its edge; behind the eye, as the water at its foot)
    vec3 deep = uSeenOn < 0.5 ? mix(uGround, uHor * vec3(0.46, 0.62, 0.57), 0.8) : min(textureLod(uSeen, vec2(0.5, 0.2), 6.0).rgb, vec3(4.0));
    vec3 up = d.y > 0.0 ? sky(d) : deep;
    if (uSeenOn < 0.5) return mix(up, deep, smoothstep(0.1, -0.1, d.y));
    vec4 q = uVP * vec4(p + d * 0.55, 1.0);
    vec2 u = inside(q.xy / max(q.w, 0.01) * 0.5 + 0.5);
    return mix(up, mix(deep, min(texture(uSeen, u).rgb, vec3(6.0)), step(0.05, q.w)), smoothstep(0.5, 0.0, d.y));
  }`;

const SHEET_VS = /* glsl */ `${HEAD}
  in vec2 aC; in vec4 iA; in vec4 iB; in vec4 iC;
  out vec3 vW, vN; out vec2 vS; flat out vec4 vH; flat out vec4 vI; out float vZ;
  // a place on it: u round it, v up it; lengths by the thing's size (iC.y times a coconut's), times by the root of that
  vec3 at(float u, float v) {
    float a = u * 6.283185, L = iC.y, S = sqrt(L), R0 = iA.w, md = iB.x, T = iB.y, V0 = iB.z, sd = iB.w; vec2 d = vec2(cos(a), sin(a));
    if (md < 0.5) {
      float ns = vn(d * 2.1 + sd), fi = pow(0.5 + 0.5 * sin(a * 15.0 + sd + 1.6 * sin(a * 3.0 + sd * 2.0)), 3.0), Te = 0.10 * S, te = (1.0 - v) * min(T, Te), q = T - te;
      float vy = V0 * (1.0 - 0.6 * te / Te) * (0.72 + 0.5 * ns) + fi * 0.26 * V0 * v * v, vr = V0 * (0.44 + 0.26 * ns) * (1.0 - 0.25 * te / Te), g = 2.4 / S;
      float r = R0 * (0.92 + 0.3 * te / Te) + vr * (1.0 - exp(-g * q)) / g;
      vec2 k = d * r + vec2(vn(vec2(u * 9.0, v * 3.0 + T * 2.0) + sd) - 0.5, vn(vec2(u * 9.0 + 4.0, v * 3.0 - T * 2.0) + sd) - 0.5) * 0.05 * L * v;
      return iA.xyz + vec3(k.x, vy * q - 4.905 * q * q - 0.01, k.y);
    }
    if (md < 1.5) {
      float q = T, H = max(V0 * q - 4.905 * q * q, 0.0), K = pow(L, 0.75);
      float r = (0.05 * pow(1.0 - v, 3.0) + 0.0075 + 0.0125 * exp(-pow((v - 0.95) / 0.055, 2.0)) * step(T, 0.72 * V0 / 9.81) + 0.003 * sin(v * 26.0 - T * 30.0 / S + sd)) * K;
      r *= smoothstep(1.02, 0.985, v);
      vec2 b = vec2(sin(v * 3.0 + sd), cos(v * 2.3 + sd)) * 0.02 * v * K;
      return iA.xyz + vec3(d.x * r + b.x, H * v - 0.012, d.y * r + b.y);
    }
    float gap = iC.x, flat_ = iC.z, tall = iC.w;
    if (md < 2.5) {
      // (from the sea's surface up to where it still holds to the thing: closer in to its lowest the higher that is)
      float g01 = smoothstep(0.0, 0.13 * S, gap), th = mix(1.25, 0.35, g01), rc = R0 * mix(sin(th), mix(0.98, 0.6, g01), flat_), yc = gap + tall * (1.0 - cos(th)) * (1.0 - 0.85 * flat_);
      float nk = 1.0 - (0.35 + 0.35 * g01) * sin(3.14159 * v) * (0.7 + 0.6 * vn(d * 2.0 + sd));
      float r = mix(R0 * (1.12 + 0.2 * clamp(yc / (0.1 * L), 0.0, 1.0)), rc, v) * nk + 0.006 * S * sin(a * 9.0 + sd + v * 4.0);
      return iA.xyz + vec3(d.x * r, mix(-0.02, max(yc, -0.02), v), d.y * r);
    }
    // (over it as it comes up through the surface)
    float th = (1.0 - v) * 1.7, r = R0 * 1.03 * sin(min(th, 1.5708)), y = gap + tall + tall * 1.03 * cos(th);
    float low = smoothstep(0.03 * S, -0.02, y);
    return iA.xyz + vec3(d.x * r * (1.0 + 0.25 * low), max(y, -0.012), d.y * r * (1.0 + 0.25 * low));
  }
  void main() {
    vec3 p = at(aC.x, aC.y), u = at(aC.x + 0.004, aC.y), v = at(aC.x, min(aC.y + 0.02, 1.0)), z = at(aC.x, aC.y - 0.02);
    vW = (modelMatrix * vec4(p, 1.0)).xyz; vN = normalize(cross(v - z, u - p) + 1e-9); vS = aC; vH = iB; vI = vec4(iC.xy, iC.zw);
    vec4 c = viewMatrix * vec4(vW, 1.0); vZ = -c.z;
    gl_Position = projectionMatrix * c;
  }`;
const SHEET_FS = /* glsl */ `${FHEAD}
  in vec3 vW, vN; in vec2 vS; flat in vec4 vH; flat in vec4 vI; in float vZ;
  out vec4 o;
  void main() {
    if (behind(vZ, 0.02)) discard;
    float md = vH.x, S = sqrt(vI.y), ag = vH.y / S, sd = vH.w, gap = vI.x / S; bool jet = md > 0.5 && md < 1.5, web = md > 1.5 && md < 2.5;
    vec3 V = normalize(uEye - vW);
    float turns = jet ? 1.0 : max(3.0, floor(2.0 * S + 1.0));
    vec2 k = vec2(vS.x * turns, vS.y * (md < 0.5 ? 0.55 : 0.35) - ag * (md < 0.5 ? 0.25 : 0.9)) + sd;
    vec4 f = texture(uWave, k), h = texture(uWave, k * vec2(3.0, 1.9) + 0.3);
    f = (f - 0.5) * 6.0; h = (h - 0.5) * 6.0;
    vec3 N = normalize(vN), T_ = normalize(cross(N, vec3(0.01, 1.0, 0.02))), B = cross(N, T_);
    N = normalize(N + (T_ * (f.x + h.x * 0.7) + B * (f.y + h.y * 0.7)) * (jet ? 0.1 : 0.15)); if (dot(N, V) < 0.0) N = -N;
    float nv = max(dot(N, V), 0.0);
    // the sheet thins, opens in holes, and the bands between them draw into threads
    float th = 0.5 + 0.17 * f.w + 0.11 * h.w + 0.09 * sin(vS.x * 94.2 + sd);
    float cut = md < 0.5 ? mix(-0.1, 1.05, smoothstep(0.04, 0.27, ag)) + 0.22 * vS.y * smoothstep(0.03, 0.2, ag) : jet ? -1.0 : web ? mix(-0.2, 0.95, smoothstep(0.02, 0.15, gap)) + 0.1 * sin(vS.y * 3.14) : mix(-0.15, 1.1, smoothstep(0.03, 0.4, ag)) + 0.35 * (vS.y - 0.4);
    float aa = fwidth(th) + 0.01, al = smoothstep(cut - aa, cut + aa, th) * (jet ? smoothstep(0.0, 0.16, vS.y) : web ? smoothstep(0.0, 0.22, vS.y) : 1.0), rim = 1.0 - smoothstep(cut, cut + 0.13, th);
    if (al < 0.01) discard;
    vec3 d1 = normalize(-V - N * (0.16 + 0.35 * rim)), r = reflect(-V, N);
    // (the jet is water all through, and turns what is behind it over as a drop does)
    if (jet) { vec3 t1 = refract(-V, N, 0.75), e2 = N - 2.0 * dot(N, t1) * t1, t2 = refract(t1, -e2, 1.333); d1 = dot(t2, t2) < 0.01 ? reflect(t1, -e2) : t2; }
    vec3 bg = seen(vW, d1);
    float F = clamp(fres(nv) * 1.7 + 0.02, 0.0, 1.0);
    vec3 sun = uSunCol * 2.8, c = mix(bg * vec3(0.95, 0.985, 0.98), seen(vW, r), F);
    c += sun * pow(max(dot(r, uSunDir), 0.0), 420.0) * 16.0 + sun * pow(max(dot(refract(-V, N, 0.75), uSunDir), 0.0), 40.0) * 0.5;
    c *= 1.0 - 0.3 * rim * (1.0 - rim) * 4.0;
    if (jet) c += uHor * 0.35 * pow(1.0 - nv, 2.0) + bg * 0.12;
    c += (sun * 0.05 + uHor * 0.08) * rim * rim * (1.0 + 0.8 * h.w);
    // (white where it is still full of air at its foot; a big thing's crown is torn to spray all the way up)
    float big = smoothstep(1.3, 2.6, S), air = md < 0.5 ? mix(smoothstep(0.35, 0.0, vS.y) * 0.5, 0.75, big * smoothstep(0.25, 0.8, th)) * smoothstep(0.02, 0.1, ag) : web || jet ? 0.35 * big * smoothstep(0.4, 0.8, th) : 0.0;
    c = mix(c, uWhite * (0.75 + 0.3 * h.w), clamp(air, 0.0, 0.85) * smoothstep(0.3, 0.8, th));
    o = done(vec4(c, 1.0) * al * (md < 0.5 ? 0.92 : 1.0));
  }`;

const DROP_VS = /* glsl */ `${HEAD}
  in vec2 aC; in vec4 iA; in vec4 iB;
  out vec2 vQ; out vec3 vP, vX, vY; flat out vec2 vK; out float vZ;
  void main() {
    vec3 cx = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]), cy = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]), v = iB.xyz, p = (modelMatrix * vec4(iA.xyz, 1.0)).xyz;
    float r = iA.w, z = -(viewMatrix * vec4(p, 1.0)).z;
    vec2 s = vec2(dot(v, cx), dot(v, cy)); float l = length(s); s = l > 0.02 ? s / l : vec2(0.0, 1.0);
    // (as long as it flies in a thousandth of a second of the picture's own time, more while it is still a piece of a thread; never thinner than a pixel, but fainter)
    float len = r * (1.0 + min(iB.w, 9.0)) + l * 0.0011 * uPace, px = 1.2 * uPx * max(z, 0.1), rr = max(r, px * 0.55);
    vY = cx * s.x + cy * s.y; vX = cx * s.y - cy * s.x; vP = p;
    vec3 w = p + vX * aC.x * (rr / (1.0 + 0.35 * min(iB.w, 3.0)) + px * 0.5) + vY * aC.y * (len + px * 0.5);
    vQ = aC; vK = vec2(r / rr, iB.w); vZ = z;
    gl_Position = z < 0.05 || r <= 0.0 ? vec4(2.0, 2.0, 2.0, 1.0) : projectionMatrix * viewMatrix * vec4(w, 1.0);
  }`;
const DROP_FS = /* glsl */ `${FHEAD}
  in vec2 vQ; in vec3 vP, vX, vY; flat in vec2 vK; in float vZ;
  out vec4 o;
  void main() {
    vec2 s = vQ; s.x *= 1.0 + 0.22 * s.y * step(0.4, vK.y);
    float r2 = dot(s, s);
    if (r2 > 1.0 || behind(vZ, 0.01)) discard;
    vec3 V = normalize(uEye - vP), N = normalize(vX * s.x + vY * s.y + V * sqrt(1.0 - r2));
    // in through the front of the drop, out through its back: what lies behind arrives upside down
    vec3 t1 = refract(-V, N, 0.75), e2 = N - 2.0 * dot(N, t1) * t1, t2 = refract(t1, -e2, 1.333); if (dot(t2, t2) < 0.01) t2 = reflect(t1, -e2);
    float nv = max(dot(N, V), 0.0), F = fres(nv); vec3 r = reflect(-V, N), sun = uSunCol * 2.8;
    vec3 c = seen(vP, t2) * 0.96;
    c = mix(c, seen(vP, r), clamp(F * 1.25, 0.0, 1.0));
    c += sun * pow(max(dot(r, uSunDir), 0.0), 160.0) * 14.0 + sun * pow(max(dot(t2, uSunDir), 0.0), 48.0) * 5.0;
    c *= 1.0 - 0.28 * smoothstep(0.55, 0.92, r2) * (1.0 - F) * (1.0 - 0.7 * smoothstep(1.0, 4.0, vK.y));
    float e = fwidth(r2) * 1.2;
    o = done(vec4(c, 1.0) * smoothstep(1.0, 1.0 - max(e, 0.12), r2) * vK.x * vK.x);
  }`;

const RING_VS = /* glsl */ `${HEAD}
  in vec2 aC; in vec4 iA; in vec4 iB;
  out vec2 vP; out vec3 vW; flat out vec4 vR, vF; out float vZ;
  void main() {
    // (short waves run a hand's breadth or two a second, a big thing's as fast as a walk)
    float t = iA.w, wide = iB.y, c = 0.24 + 0.72 * sqrt(max(wide - 0.03, 0.0)), life = clamp(wide * 4.0, 0.6, 2.2) * 1.5, big = wide * 0.5 + c * t + 0.05 + 0.4 * wide;
    vP = aC * big; vW = (modelMatrix * vec4(iA.xyz, 1.0)).xyz + vec3(vP.x, 0.004, vP.y);
    vR = vec4(t, iB.x, wide, c); vF = vec4(iB.z, iB.w, life, 0.0);
    vec4 q = viewMatrix * vec4(vW, 1.0); vZ = -q.z;
    gl_Position = projectionMatrix * q;
  }`;
const RING_FS = /* glsl */ `${FHEAD}
  uniform sampler2D uFoam; uniform float uFine;
  in vec2 vP; in vec3 vW; flat in vec4 vR, vF; in float vZ;
  out vec4 o;
  void main() {
    if (behind(vZ, 0.03)) discard;
    float t = vR.x, d = length(vP), wide = vR.z, R = wide * 0.5 + vR.w * t, q = t / vF.z;
    // a packet of rings, the shortest ahead, that spreads as it runs and is worn down by it
    float wl = 0.011 + 0.014 * t + 0.2 * wide, w = (R - d) / wl, many = 1.1 + 2.0 * t + 1.6 * smoothstep(0.1, 0.3, wide);
    float env = exp(-pow((w - 1.0) / many, 2.0)) * smoothstep(-0.9, 0.2, w), gone = exp(-2.2 * q) * (1.0 - smoothstep(0.7, 1.0, q)) * sqrt((0.5 * wide + 0.01) / (d + 0.5 * wide + 0.01));
    float amp = min(abs(vR.y) * 6.2832 / wl, 1.1) * (wide > 0.14 ? uFine : 0.6), s = amp * sin(6.2832 * w * (1.0 + 0.09 * w)) * env * gone * smoothstep(0.5, 0.22, uPx * vZ / wl);
    vec2 dir = vP / max(d, 1e-4);
    vec3 v = normalize(uEye - vW), n = normalize(vec3(-dir.x * s, 1.0, -dir.y * s)), r = reflect(-v, n), r0 = vec3(-v.x, v.y, -v.z);
    float f = fres(max(dot(n, v), 0.02)), f0 = fres(max(v.y, 0.02));
    vec3 dl = sky(vec3(r.x, abs(r.y), r.z)) * f - sky(r0) * f0 + uSunCol * 2.8 * pow(max(dot(r, uSunDir), 0.0), 340.0) * 7.0 * min(1.0, abs(s) * 12.0);
    if (uSeenOn > 0.5) {
      // (what lies under it shifts with its slope)
      vec4 a = uVP * vec4(vW, 1.0), b = uVP * vec4(vW + vec3(dir.x, 0.0, dir.y) * -s * 0.16, 1.0);
      dl += (min(texture(uSeen, b.xy / b.w * 0.5 + 0.5, 1.5).rgb, vec3(4.0)) - min(texture(uSeen, a.xy / a.w * 0.5 + 0.5, 1.5).rgb, vec3(4.0))) * (1.0 - f);
    }
    // what it leaves in the middle: froth, broken up as the sea's is, soon gone
    float lace = texture(uFoam, vW.xz / 1.1 + vF.y).r, big = texture(uFoam, vW.zx / 3.7 + vF.y * 1.7).r;
    float fo = vF.x * uFine * (1.0 - smoothstep(0.25, 1.0, (d + (big - 0.5) * wide * 0.8) / (wide * 1.2 + 0.05 + 0.5 * min(t, 1.2)))) * exp(-t / 1.2) * (1.0 - smoothstep(0.6, 1.0, q));
    fo = smoothstep(0.0, 0.55, fo * 0.95 + lace * 0.9 + big * 0.35 - 0.98) * 0.9;
  #ifdef IN_SCENE
    float dark = clamp(-min(dl.r, min(dl.g, dl.b)) / 0.25, 0.0, 0.5); dl = max(dl, 0.0);
  #else
    float dark = 0.0;      // (a half-float frame takes away as it adds)
  #endif
    o = done(vec4(dl * (1.0 - fo) + uWhite * (0.7 + 0.4 * lace) * fo, max(dark, fo)));
  }`;

/** a tile of crossing waves, made once in Rust: slopes across and along, slope squared, height, each round a half */
function waves(): THREE.DataTexture {
  const n = 256, t = new THREE.DataTexture(built.waves_tile(n, 60, 2, 26, 2.2, 11) as Uint8Array<ArrayBuffer>, n, n, THREE.RGBAFormat);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

class Row {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private readonly buf: THREE.InstancedInterleavedBuffer;
  constructor(most: number, private readonly size: number, g: THREE.InstancedBufferGeometry, m: THREE.ShaderMaterial) {
    this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(most * size), size).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedInterleavedBuffer;
    ['iA', 'iB', 'iC'].slice(0, size / 4).forEach((n, k) => g.setAttribute(n, new THREE.InterleavedBufferAttribute(this.buf, 4, k * 4)));
    g.instanceCount = 0;
    this.mesh = new THREE.Mesh(g, m);
    this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.visible = false;
    memory.add('shore', most * size * 4);
  }
  send(at: number, n: number): void {
    this.mesh.visible = n > 0;
    this.mesh.geometry.instanceCount = n;
    if (!n) return;
    this.buf.array.set(new Float32Array(memoryOf().buffer, at, n * this.size));
    this.buf.needsUpdate = true;
  }
}
const quads = (): THREE.InstancedBufferGeometry => { const g = new THREE.InstancedBufferGeometry(); g.setAttribute('aC', new THREE.Float32BufferAttribute([-1, -1, 1, -1, -1, 1, 1, 1], 2)); g.setIndex([0, 1, 2, 2, 1, 3]); return g; };

/** one of them as the kernel has it now: its number, how it stands, its state, how wet it is, how long it has been out (s), the sea's level there, how much of it is under */
export interface Plunged { id: number; x: number; y: number; z: number; yaw: number; pitch: number; roll: number; state: number; wet: number; out: number; level: number; under: number }

export class Plunges {
  /** drawn in a pass of its own, after the sea's, or (Low, which has no passes) with the scene */
  readonly pass: Pass | null;
  private readonly scene = new THREE.Scene();
  private rows: Row[] = [];
  private k: built.Plunge | null = null;
  private readonly ox: number; private readonly oz: number;
  private readonly copy: THREE.WebGLRenderTarget | null = null;
  private readonly over: THREE.Mesh | null = null;
  private readonly overScene = new THREE.Scene();
  private any = false;
  private pools: Pools | null = null;
  private readonly one: Plunged = { id: 0, x: 0, y: 0, z: 0, yaw: 0, pitch: 0, roll: 0, state: 0, wet: 0, out: 0, level: 0, under: 0 };
  private readonly u = { uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() }, uWhite: { value: new THREE.Color() }, uSkyCol: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uGround: { value: new THREE.Color() },
    uEye: { value: new THREE.Vector3() }, uVP: { value: new THREE.Matrix4() }, uSeen: { value: null as THREE.Texture | null }, uSeenOn: { value: 0 }, uWave: { value: null as THREE.Texture | null }, uFoam: { value: null as THREE.Texture | null },
    uDepth: { value: null as THREE.Texture | null }, uRes: { value: new THREE.Vector2() }, uNF: { value: new THREE.Vector2() }, uPx: { value: 0.001 }, uFine: { value: 1 }, uPace: { value: 1 } };
  /** the sea's level at a place now (world x, z), its waves and all, and the ground's height there */
  level: (x: number, z: number) => number = () => 0;
  bed: (x: number, z: number) => number = () => -10;
  /** where the sea reads the rings itself the big ones are laid in its water (ripples.ts, High and Ultra) */
  ripples: Ripples | null = null;
  /** a thing met the water: x, z, mass (kg), speed (m/s), how wide (m) */
  onHit: ((x: number, z: number, mass: number, speed: number, wide: number) => void) | null = null;
  readonly ready: Promise<void>;
  private readonly ring = new Float32Array(12);
  private seeds = 1;

  /** `drops` Quality.shoreDrops; about (`x`, `z`), the world place they are measured from; `into`: drawn with the scene */
  constructor(private readonly renderer: THREE.WebGLRenderer, private readonly view: THREE.PerspectiveCamera, private readonly light: () => SplashLight, private readonly fog: () => THREE.Color | null, drops: number, x: number, z: number, foam: THREE.Texture, private readonly into: THREE.Scene | null) {
    this.ox = Math.round(x); this.oz = Math.round(z);
    this.u.uFoam.value = foam;
    const raw = (vs: string, fs: string) => new THREE.ShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: vs, fragmentShader: fs, uniforms: this.u, transparent: true, depthTest: !!into, defines: into ? { IN_SCENE: '' } : {}, depthWrite: false, side: THREE.DoubleSide,
      forceSinglePass: true, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor });
    const A = drops >= 600 ? 180 : 120, B = drops >= 600 ? 16 : 10, p: number[] = [], ix: number[] = [], g = new THREE.InstancedBufferGeometry();
    for (let b = 0; b <= B; b++) for (let a = 0; a <= A; a++) { p.push(a / A, b / B); if (a < A && b < B) { const i = b * (A + 1) + a; ix.push(i, i + 1, i + A + 1, i + A + 1, i + 1, i + A + 2); } }
    g.setAttribute('aC', new THREE.Float32BufferAttribute(p, 2)); g.setIndex(ix);
    this.rows = [new Row(RINGS, RING, quads(), raw(RING_VS, RING_FS)), new Row(SHEETS, SHEET, g, raw(SHEET_VS, SHEET_FS)), new Row(drops + 1, DROP, quads(), raw(DROP_VS, DROP_FS))];
    this.rows.forEach((r, i) => { r.mesh.matrix.makeTranslation(this.ox, 0, this.oz); r.mesh.matrixWorldNeedsUpdate = true; r.mesh.renderOrder = 61 + i; r.mesh.name = 'plunge'; (into ?? this.scene).add(r.mesh); });
    if (into) { this.pass = null; for (const r of this.rows) r.mesh.onBeforeRender = (w) => { this.lit(w.domElement.height); }; } else {
      this.copy = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter });
      const t = new THREE.BufferGeometry(); t.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
      this.over = new THREE.Mesh(t, new THREE.ShaderMaterial({ uniforms: { t: { value: null } }, depthTest: false, depthWrite: false, vertexShader: 'varying vec2 v; void main() { v = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }', fragmentShader: 'uniform sampler2D t; varying vec2 v; void main() { gl_FragColor = vec4(min(texture2D(t, v).rgb, vec3(12.0)), 1.0); }' }));
      this.over.frustumCulled = false; this.overScene.add(this.over);
      this.pass = new SplashPass({ get on() { return me.any || me.wetAir; } }, (r, to) => { this.draw(r, to); }, (d) => { this.u.uDepth.value = d; });
      this.pass.name = 'PlungePass';
    }
    const me = this;
    this.ready = loadShore().then(async () => {
      // (the water that moves is the frame bent: where there is no copy of it, drawn with the scene, there are the rings alone)
      const side = into ? 0 : drops >= 600 ? 160 : 96;
      this.k = new built.Plunge(drops, side); this.u.uWave.value = waves();
      if (side) this.pools = new Pools(this.k, side, this.u, HEAD, FHEAD, this.scene, this.ox, this.oz);
      // (each program's first use now and not with the first thing dropped)
      if (!into) { for (const r of this.rows) r.mesh.visible = true; this.pools?.show(true); await renderer.compileAsync(this.scene, view); for (const r of this.rows) r.mesh.visible = false; this.pools?.show(false); }
    });
  }
  /** a thing let go at world (x, y, z), its middle, already falling at `speed` m/s; what it is and which way it lies */
  letGo(id: number, x: number, y: number, z: number, yaw: number, speed: number, o: PlungeKind): void { this.k?.let_go(id, x - this.ox, y, z - this.oz, yaw, speed, o.r, o.tall, o.flat, o.mass, o.dense, o.leak); }
  /** where water runs off it: places on its lowest edges in its own frame about its middle (x, y, z each) */
  tips(id: number, at: Float32Array): void { this.k?.tips(id, at); }
  /** lifted out, or, once out, let go again */
  turn(id: number): void { this.k?.turn(id); }
  /** falling, in, coming up, held; -1: there is none of that number */
  state(id: number): number { return this.k?.state(id) ?? -1; }
  take(id: number): void { this.k?.take(id); }
  clear(): void { this.k?.clear(); }
  /** a drop let go at a place, falling to `level`: water (`wet`: it leaves a ring) or not */
  drip(x: number, y: number, z: number, r: number, level: number, wet: boolean): void { this.k?.drip(x - this.ox, y, z - this.oz, r, level, wet); }
  /** `dt` s on (0: held); each of the things as it stands is given to `each` */
  frame(dt: number, each: (b: Plunged) => void): void {
    const k = this.k;
    if (!k) return;
    const n = k.many();
    let heap = new Float32Array(memoryOf().buffer), at = k.bodies_ptr() >> 2;
    if (dt > 0) for (let i = 0; i < n; i++) {
      // (where it was a frame ago: one just let go is asked about where it falls)
      const x = heap[at + i * BODY] + this.ox, z = heap[at + i * BODY + 2] + this.oz;
      if (Number.isFinite(x)) k.sea(i, this.level(x, z), this.bed(x, z));
    }
    if (dt > 0) this.pools?.lay(this.level);
    this.any = k.step(dt);
    this.pools?.frame(this.view.position);
    heap = new Float32Array(memoryOf().buffer); at = k.bodies_ptr() >> 2;
    const b = this.one;
    for (let i = 0; i < n; i++) {
      const o = at + i * BODY;
      b.x = heap[o] + this.ox; b.y = heap[o + 1]; b.z = heap[o + 2] + this.oz; b.yaw = heap[o + 3]; b.pitch = heap[o + 4]; b.roll = heap[o + 5];
      b.state = heap[o + 6]; b.wet = heap[o + 7]; b.out = heap[o + 8]; b.level = heap[o + 9]; b.id = heap[o + 10]; b.under = heap[o + 11];
      each(b);
    }
    const h = k.hits_ptr() >> 2;
    for (let i = 0; i < k.hits(); i++) this.onHit?.(heap[h + i * HIT] + this.ox, heap[h + i * HIT + 1] + this.oz, heap[h + i * HIT + 2], heap[h + i * HIT + 3], heap[h + i * HIT + 4]);
    // (the wide ones into the sea's own water: one less than four of its squares across came out as black specks all over the bed)
    const r = this.ripples, g = k.begun_ptr() >> 2;
    this.u.uFine.value = r ? 0.45 : 1;
    if (r) for (let i = 0; i < k.begun(); i++) {
      const o = g + i * 6, wide = heap[o + 4];
      if (wide < r.cell * 4) continue;
      this.ring.set([heap[o], heap[o + 1], heap[o + 2], 0, heap[o + 3] / (0.12 * Math.sqrt(wide)), wide, 0, 0, heap[o + 5], 0, 0, 0]);
      r.put(this.ring, 0, 1, this.ox, this.oz, r.now());
    }
    this.rows[0].send(k.rings_ptr(), k.rings()); this.rows[1].send(k.sheets_ptr(), k.sheets()); this.rows[2].send(k.drops_ptr(), k.drops());
  }
  get on(): boolean { return this.any; }
  // ---- what the rain does on things near by (rainOn.ts), drawn with the drops
  private readonly rains = new Set<RainOn>();
  private wetAir = false;
  /** a thing for the rain to strike and run off: its triangles in its own frame */
  async rainOn(pos: Float32Array, idx: Uint32Array, seed?: number): Promise<RainOn> {
    await this.ready;
    const { RainOn } = await import('./rainOn'), o = new RainOn(pos, idx, this.u, !this.pass, seed);
    (this.into ?? this.scene).add(o.mesh);
    if (this.pass) await this.renderer.compileAsync(o.mesh, this.view, this.scene);
    this.rains.add(o);
    return o;
  }
  rainOff(o: RainOn): void { this.rains.delete(o); o.dispose(); }
  /** after each has been told where it is: whether any is to be drawn */
  rained(any: boolean): void { this.wetAir = any && this.rains.size > 0; }
  private lit(tall: number): void {
    const u = this.u, v = this.view;
    airLight(u, this.light(), this.fog());
    u.uEye.value.setFromMatrixPosition(v.matrixWorld);
    u.uVP.value.multiplyMatrices(v.projectionMatrix, v.matrixWorldInverse);
    u.uNF.value.set(v.near, v.far);
    u.uPx.value = (2 * Math.tan((v.fov * Math.PI) / 360)) / tall;
    u.uPace.value = shorePace();
  }
  private draw(r: THREE.WebGLRenderer, into: THREE.WebGLRenderTarget): void {
    const c = this.copy!, w = Math.max(2, into.width >> 1), h = Math.max(2, into.height >> 1);
    if (c.width !== w || c.height !== h) c.setSize(w, h);
    // (the rain's own small drops alone are not worth a copy of the frame: they bend the sky)
    this.u.uSeenOn.value = this.any ? 1 : 0;
    if (this.any) {
      ((this.over!.material as THREE.ShaderMaterial).uniforms.t as { value: THREE.Texture }).value = into.texture;
      r.setRenderTarget(c);
      r.render(this.overScene, this.view);
      this.u.uSeen.value = c.texture;
    }
    this.u.uRes.value.set(into.width, into.height);
    this.lit(into.height);
    r.setRenderTarget(into);
    r.render(this.scene, this.view);
  }
}
