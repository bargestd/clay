// The mall's depth: tiles that stand out of their grout, blocks with sunk joints, slats with a groove between them, and the stacked stone of the court's pillars
// (Kobina, 30 Dec 2026: "some shops like Nom & Regret have tiling but not depth. let's add the POM there as well"). Quality.mallRelief: 0 as before; 1 their slopes
// alone; more, that many steps of a march through their depth too, close to. A tile's height is worked out from where it is, as its colour is: no picture, no read.
// The stone is the outside's own (src/surface/ledge.ts), in the arrays it shares with the straw.
import plan from './plan.json';
import { LEDGE_GLSL, type Scans } from '../surface/ledge';
import { GRATE_GLSL } from '../surface/grate';
import { FADE_GLSL, fadeUniform } from '../render/fade';

/** what the stacked stone is drawn from: its arrays, Quality.thatch and Quality.thatchRelief; `tiles`: Quality.mallRelief */
export interface Relief { scans: Scans | null; size: number; steps: number; tiles: number }
export const reliefKey = (r: Relief): string => `${r.scans ? r.size : 0}.${r.steps}.${r.tiles}`;
export const reliefUniforms = (r: Relief): object => ({ uFade: fadeUniform, ...(r.scans ? { uThA: r.scans.a, uThN: r.scans.n, uThOn: r.scans.on } : {}) });

const n = (v: number): string => v.toFixed(5);
/** the court's long side, which its blocks run along, and its middle */
const COURT = (() => { const r = plan.courtRing, dx = r[4] - r[2], dy = r[5] - r[3], l = Math.hypot(dx, dy), k = r.length / 2; let x = 0, y = 0; for (let i = 0; i < k; i++) { x += r[i * 2] / k; y += r[i * 2 + 1] / k; } return { d: [dx / l, dy / l], c: [x, y] }; })();
/** the jets' pad, half its length and width (wasm/accra-mall court.rs PAD): its drain runs round it */
const PAD = [4, 2];

export const reliefGlsl = (r: Relief): string => /* glsl */ `
#define MALL_RELIEF ${r.tiles}
#define LEDGE ${r.scans && r.size > 512 ? r.steps : 0}
${r.scans ? '#define LEDGE_TEX\nuniform highp sampler2DArray uThA; uniform float uThOn;' : ''}
${r.scans && r.size > 512 ? '#define LEDGE_FULL\nuniform highp sampler2DArray uThN;' : ''}
#define MALL_ST_ON ${r.scans ? '* uThOn' : ''}
#define LG_H(p) mh(p)
#define LG_N(p) mn(p)
${FADE_GLSL}
${LEDGE_GLSL}
${GRATE_GLSL}
vec3 mNn; bool mBent = false;                          // the face as it is felt, and whether it differs from the mesh's
// the court's own axes: metres along its long side and across it, from its middle
vec2 mCourt(vec2 xz) { vec2 q = vec2(xz.x, -xz.y) - vec2(${n(COURT.c[0])}, ${n(COURT.c[1])}); return vec2(dot(q, vec2(${n(COURT.d[0])}, ${n(COURT.d[1])})), dot(q, vec2(${n(-COURT.d[1])}, ${n(COURT.d[0])}))); }
// blocks 200 x 100 mm laid herringbone, square to the court (the video's): how far in from a block's edge (m), and which block
float mHerring(vec2 p, out vec2 id) {
  p *= 10.0; vec2 c = floor(p), q = p - c; float k = mod(c.x - c.y, 4.0); vec4 e;
  if (k < 0.5) { e = vec4(q.x, 2.0 - q.x, q.y, 1.0 - q.y); id = c; }
  else if (k < 1.5) { e = vec4(q.x + 1.0, 1.0 - q.x, q.y, 1.0 - q.y); id = c - vec2(1.0, 0.0); }
  else if (k > 2.5) { e = vec4(q.x, 1.0 - q.x, q.y, 2.0 - q.y); id = c; }
  else { e = vec4(q.x, 1.0 - q.x, q.y + 1.0, 1.0 - q.y); id = c - vec2(0.0, 1.0); }
  return 0.1 * min(min(e.x, e.y), min(e.z, e.w));
}
// the lines of darker blocks: round the jets and across the court from its pillars
float mBand(vec2 p) { vec2 a = abs(p - vec2(0.0, 0.0)) - vec2(5.6, 3.6); float d = abs(max(a.x, a.y)) - 0.15; d = min(d, max(abs(mod(p.x + 6.0, 12.0) - 6.0) - 0.15, -max(a.x, a.y))); return step(d, 0.0); }
#if MALL_RELIEF > 0
// how high a face stands at a place, 0 the bottom of its joint, 1 its top
float mHigh(vec2 p, int f) {
  if (f == 8) { vec2 id; float e = mHerring(p, id) - 0.0016; return smoothstep(0.0, 0.0065, e) * (0.80 + 0.20 * mh(id)) - 0.05 * mn(p * 90.0); }
  if (f == 16) { float r = floor(p.y / 0.075); vec2 q = vec2(p.x + 0.1 * mod(r, 2.0), p.y), a = (0.5 - abs(fract(q / vec2(0.2, 0.075)) - 0.5)) * vec2(0.2, 0.075) - 0.0018; float e = min(a.x, a.y); return 0.86 * clamp(e / 0.0085, 0.0, 1.0) + 0.14 * step(0.0, e); }
  if (f == 18) { vec2 a = (0.5 - abs(fract(p / vec2(0.6, 0.3)) - 0.5)) * vec2(0.6, 0.3) - 0.0012; return smoothstep(0.0, 0.004, min(a.x, a.y)); }
  float s = abs(fract(p.y / 0.1) * 0.1 - 0.02); return smoothstep(0.0035, 0.0065, s);
}
float mDeepOf(int f) { return f == 8 ? 0.008 : f == 16 ? 0.0065 : f == 18 ? 0.0025 : 0.012; }
// where the eye meets it; its slope there; how much of its light is left (a joint's bottom)
vec2 mRelief(vec2 p, int f, vec3 V, float px, float dist, out vec2 slope, out float left) {
  float deep = mDeepOf(f), near = 1.0 - smoothstep(0.0035, f == 8 ? 0.0085 : 0.0110, px); slope = vec2(0.0); left = 1.0;
  if (near <= 0.0) return p;
  #if MALL_RELIEF > 1
  float rel = 1.0 - smoothstep(5.0, 9.0, dist);
  if (rel > 0.0) {
    vec2 run = V.xy * (-deep * rel / max(V.z, 0.16)); float st = 1.0 / float(MALL_RELIEF), dw = 0.0, hit = 1.0;
    for (int i = 0; i <= MALL_RELIEF; i++) { float t = float(i) * st, d = mHigh(p + run * t, f) - (1.0 - t); if (d >= 0.0) { hit = i == 0 ? 0.0 : t - st * d / max(d - dw, 1e-4); break; } dw = d; }
    p += run * hit;
  }
  #endif
  float e = max(0.0007, 0.6 * px); slope = near * deep / (2.0 * e) * vec2(mHigh(p + vec2(e, 0.0), f) - mHigh(p - vec2(e, 0.0), f), mHigh(p + vec2(0.0, e), f) - mHigh(p - vec2(0.0, e), f));
  left = mix(1.0, 0.45 + 0.55 * clamp(mHigh(p, f) * 1.6, 0.0, 1.0), near); return p;
}
#endif
`;
/** at the head of the finishes: a place on a face seen through its depth. (`p`, `f`, `n` are theirs; the derivatives are taken before any branch) */
export const RELIEF_HEAD = /* glsl */ `
  mNn = normalize(mWn); vec2 mGx = dFdx(p), mGy = dFdy(p), mFw = abs(mGx) + abs(mGy) + 1e-5; float mLeft = 1.0; LgOut mLg; GtOut mGt;
  if (f == 32 || f == 34 || (MALL_RELIEF > 0 && (f == 8 || f == 16 || f == 18 || f == 26))) {
    bool flat_ = n.y > 0.5; vec3 T = flat_ ? vec3(1.0, 0.0, 0.0) : normalize(vec3(-mWn.z, 0.0, mWn.x)), B = flat_ ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
    if (f == 8 || f == 34) { vec2 a = vec2(${n(COURT.d[0])}, ${n(COURT.d[1])}); T = vec3(a.x, 0.0, -a.y); B = vec3(-a.y, 0.0, -a.x); }
    vec3 to = cameraPosition - uMallAt - mWp; float dist = length(to); to /= dist; vec3 V = vec3(dot(to, T), dot(to, B), max(dot(to, mNn), 0.02));
    if (f == 32) { float m = mn(mWp.xz * 0.35); mLg = ledgeAt(p, mGx, mGy, V, fadeK(uFade[FADE_LEDGE], dist, m)MALL_ST_ON, fadeK(uFade[FADE_THATCH_RELIEF], dist, m)); mNn = normalize(T * mLg.tn.x + B * mLg.tn.y + mNn * mLg.tn.z); mBent = true; }
    // (the drain round the jets' pad, wasm/accra-mall court.rs PAD: which of its four runs, along it and across it; seen from straight above where there is no depth)
    else if (f == 34) { vec2 q = abs(p) - vec2(${n(PAD[0])}, ${n(PAD[1])}), s = vec2(p.x < 0.0 ? -1.0 : 1.0, p.y < 0.0 ? -1.0 : 1.0); bool lng = q.y > q.x; vec3 r = MALL_RELIEF > 0 ? -V : vec3(0.0, 0.0, -1.0);
      mGt = grateAt(lng ? p.x : p.y, lng ? q.y : q.x, lng ? vec3(r.x, r.y * s.y, r.z) : vec3(r.y, r.x * s.x, r.z), max(lng ? mFw.x : mFw.y, 1e-5), min(q.x, q.y) > 0.0 ? abs(q.y - q.x) * 0.7071 : 1.0);
      vec3 g = lng ? vec3(mGt.n.x, mGt.n.y * s.y, mGt.n.z) : vec3(mGt.n.y * s.x, mGt.n.x, mGt.n.z); mNn = normalize(T * g.x + B * g.y + mNn * g.z); mBent = true; }
    #if MALL_RELIEF > 0
    else { vec2 s; p = mRelief(p, f, V, max(max(length(mGx), length(mGy)), 1e-5), dist, s, mLeft); if (dot(s, s) > 0.0) { mNn = normalize(mNn - T * s.x - B * s.y); mBent = true; } }
    #endif
  }`;
