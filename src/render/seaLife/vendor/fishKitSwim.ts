// The swimming of the fish kit's fish (fish-kit.js SWIM_HEAD and SWIM_BODY; CC0 1.0), to the byte: tools/fish/swim.mjs copies it.
// Not to be edited: what the game adds round it is in ../kitFish.ts
export const SWIM_HEAD = `
uniform float uTime, uSnout, uLen, uLam, uBreath, uSwimAmp, uPectRest, uLookAt, uGill, uMouth, uFloor;
uniform vec2 uEyeBulge;
uniform float uEyeTurn;
uniform vec3 uEyeSlide;
uniform float uGillRimSide;
uniform float uFoldFull;
uniform vec4 uMouthShape, uMouthUpper;
uniform vec4 uMouthUpper2;
uniform float uMouthClose;
attribute vec2 jaw;
#ifdef HUMAN_FACE
attribute vec3 _exa, _exb, _exc, _exd, _exe, _exf;
uniform vec4 uExpr;
uniform vec4 uExpr2;
#endif
varying vec3 vModel;
varying float vNz;
varying float vBlindView;
varying float vPart;
varying float vRim;
varying float vEyeBack;
uniform vec3 uEnv;
uniform vec4 uFin, uFinMove, uFinMove2;
uniform vec4 uFinGain;
uniform float uFinCalm;
uniform vec4 uEyeAim, uPect2, uRibbon, uPectNew, uPectNew2, uPectNew3, uPectNew4, uPectNew5, uPectNew6;
uniform vec2 uBend2;
uniform vec4 uBend3;
uniform vec4 uLeg;
const vec3 LEG_HIP = vec3(0.08, 0.38, 0.62), LEG_KNEE = vec3(-0.96, -1.36, -1.38);
const vec3 LEG_FOLD_HIP = vec3(-1.92, -1.68, -1.74), LEG_FOLD_KNEE = vec3(-0.52, -0.45, -0.3), LEG_FOLD_YAW = vec3(-0.15, -0.3, -0.3);
const float LEG_OUT = 0.35;
const float PECT_WING_SRC = -0.471;
const vec3 PECT_WING = vec3(-1.60, 0.0, 0.0);
const float PECT_WING_DROOP = 0.0;
uniform vec4 uRodS;
uniform vec3 uRodK[3];
uniform vec3 uRodO[3];
uniform vec4 uRodQ[3];
uniform vec4 uTwist;
#ifndef FISH_INSTANCED
uniform float uPathOn;
uniform sampler2D uPathTex;
#endif
uniform vec4 uRay;
uniform float uRayEnd;
attribute vec4 pectUV;
uniform float uEyeMix;
uniform vec2 uBreathe;
#ifdef FISH_INSTANCED
attribute vec4 iSwim, iNeck, iFlut;
attribute vec3 iMisc;
vec4 uSwim, uNeck, uFlut;
float uHead, uPower;
#else
uniform vec4 uSwim, uNeck, uFlut;
uniform float uHead, uPower;
#endif
attribute vec3 _fin;
attribute vec3 _piv;
attribute vec3 flutter;
attribute float finH;
float fishH(float s, float cyc, float amp) {
  float A0 = uEnv.x * uHead + uEnv.y * s + uEnv.z * s * s;
  float A1 = (uEnv.x + uEnv.y + uEnv.z) * (0.25 + 0.75 * pow(max(s, 0.0), 1.6));
  float A = mix(A0, A1, clamp(uPower, 0.0, 1.0));
  return uLen * amp * A * sin(6.2831853 * (s / uLam - cyc));
}
float lieH(float s, float cyc, float amp) {
  float h = fishH(s, cyc, amp);
  if (uFloor == 0.0) return h;
  float k = sign(uFloor), e = 0.004 * uLen;
  float up = 0.5 * (h * k + sqrt(h * h + e * e)) - 0.5 * e;
  return mix(h, k * up, abs(uFloor));
}
mat3 rotAxis(vec3 a, float t) {
  float c = cos(t), s = sin(t), k = 1.0 - c;
  return mat3(c + a.x * a.x * k, a.y * a.x * k + a.z * s, a.z * a.x * k - a.y * s,
              a.x * a.y * k - a.z * s, c + a.y * a.y * k, a.z * a.y * k + a.x * s,
              a.x * a.z * k + a.y * s, a.y * a.z * k - a.x * s, c + a.z * a.z * k);
}
float neckInt(float s, float a, float b) {
  if (s <= a) return 0.0;
  float w = b - a;
  if (s >= b) return 0.5 * w + (s - b);
  float u = (s - a) / w;
  return w * (u * u * u - 0.5 * u * u * u * u);
}
float fishHash(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }
float whimValue(float id, float seg) {
  if (fishHash(seg * 3.7 + id * 11.0) < 0.45) return 0.0;
  return mix(-0.6, 1.0, fishHash(seg * 1.3 + id * 23.0 + 5.0));
}
float finWhim(float id, float t) {
  float T = 1.4 + 2.6 * fishHash(id * 17.0 + 0.3);
  float k = t / T + fishHash(id * 5.0 + 1.7) * 9.0;
  float seg = floor(k);
  float move = mix(0.12, 0.3, fishHash(id + seg * 0.37));
  return mix(whimValue(id, seg - 1.0), whimValue(id, seg), smoothstep(0.0, move, fract(k)));
}
vec2 eyeJump(float id, float T) {
  float k = uTime / T + fishHash(id + 1.0) * 7.0, seg = floor(k);
  vec2 g0 = vec2(fishHash(seg * 1.7 + id), fishHash(seg * 2.3 + id + 11.0));
  vec2 g1 = vec2(fishHash(seg * 1.7 - 1.7 + id), fishHash(seg * 2.3 - 2.3 + id + 11.0));
  return mix(g1, g0, smoothstep(0.0, 0.08 / T, fract(k))) - 0.5;
}
vec2 eyeGaze(float id) {
  vec2 g = eyeJump(id, 0.35 + 0.85 * fishHash(id));
  g += 0.3 * eyeJump(id + 5.3, 0.2 + 0.3 * fishHash(id + 2.0));
  g += 0.06 * vec2(sin(uTime * 1.7 + id * 5.0), sin(uTime * 2.3 + id * 3.0));
  return g;
}
`;
export const SWIM_BODY = `
#ifdef FISH_INSTANCED
uSwim = iSwim; uNeck = iNeck; uFlut = iFlut; uHead = iMisc.x; uPower = iMisc.y;
#endif
vec4 sw = uSwim, fs4 = uFin;
float seed = uSnout * 17.0;
float cyc = sw.x, amp = sw.y * uSwimAmp, bend = sw.z;
vec3 fishP = position;
#ifdef HUMAN_FACE
vec3 exd = _exa * uExpr.x + _exb * uExpr.y + _exc * uExpr.z + _exd * uExpr.w + _exe * uExpr2.x + _exf * uExpr2.y;
fishP += vec3(exd.x, exd.z, -exd.y);
#endif
vec3 objectNormal = normal;
float part = floor(_fin.x + 0.5);
float fw = _fin.y;
vModel = position;
vNz = normal.z;
vBlindView = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).z;
vPart = part;
vRim = part > 6.5 && part < 11.5 ? _fin.z : 0.0;
vEyeBack = part == 6.0 ? _fin.z : 0.0;
vec3 piv = vec3(_piv.x, _piv.z, -_piv.y);
bool hasPiv = dot(_piv, _piv) > 1e-10;
mat3 R = mat3(1.0);
if (part == 4.0 && uLeg.w + uLeg.z > 0.0) {
  float sd = sign(piv.z);
  vec2 c = piv.xy;
  vec2 r = fishP.xy - c;
  float da = PECT_WING.x - PECT_WING_SRC, fc = cos(da), fs = sin(da);
  fishP.xy = c + vec2(r.x * fc - r.y * fs, r.x * fs + r.y * fc);
  objectNormal.xy = vec2(objectNormal.x * fc - objectNormal.y * fs, objectNormal.x * fs + objectNormal.y * fc);
  float zc = piv.z;
  float qy = fishP.y - c.y;
  float wa = sd * (1.5707963 + PECT_WING_DROOP), wc = cos(wa), ws = sin(wa);
  fishP.yz = vec2(c.y + qy * wc, zc + qy * ws);
  objectNormal.yz = vec2(objectNormal.y * wc - objectNormal.z * ws, objectNormal.y * ws + objectNormal.z * wc);
} else if (part == 4.0 && uPectNew.x > 0.0) {
  float sd = sign(piv.z);
  bool shp = uPectNew6.w > 0.5;
  float pu = clamp(pectUV.x, 0.0, 1.0), pv = clamp(pectUV.y, 0.0, 1.0), ph = pectUV.z;
  if (shp) {
    float pr = pectUV.y;
    pv = pr < 0.0 ? -0.3 * (1.0 - exp(pr / 0.3)) : (pr > 1.0 ? 1.0 + 0.3 * (1.0 - exp((1.0 - pr) / 0.3)) : pr);
  }
  float psi = 6.2831853 * (fs4.x + (sd > 0.0 ? 0.0 : uPect2.z) - uPectNew2.y * pv - uPectNew2.z * mix(pu, pu * pu, uPectNew6.x) - uPectNew3.x * sin(3.1415927 * pv));
  float pa = 0.5 - 0.5 * cos(psi - uPect2.w * sin(psi));
  float pdn = 0.5 - 0.5 * cos(psi - 0.55 - uPect2.w * sin(psi - 0.55));
  float pk = fs4.y / 0.3 * (1.0 - uPectNew2.w * pv);
  float phz = mix(0.2, 0.5, fishHash(sd * 3.1 + uFlut.w * 7.0));
  float open = uPectRest + sw.w + uFinMove2.y + (sd > 0.0 ? uPect2.x : uPect2.y);
  open += uFinCalm * uFinMove2.x * 0.36 * sin(6.2831853 * (phz * uFinMove.x + (sd > 0.0 ? 0.2 : 0.7)));
  open -= uFinCalm * uFinMove2.z * 0.45 * finWhim((sd > 0.0 ? 0.13 : 0.57) + uFlut.w * 3.1, uFinMove.x);
  float wide = sd > 0.0 ? uPectNew4.x : uPectNew4.y;
  float abd0 = max(0.0, uPectNew.x * open + uPectNew.y * pk * pa + wide * (0.9 + 0.35 * pa));
  abd0 += uPectNew3.y * (0.35 + 0.65 * pu) * sin(6.2831853 * fs4.x - pv * 4.62 - pu * 1.2);
  float abd = shp ? (abd0 >= 0.15 ? abd0 : (abd0 <= -0.15 ? 0.0 : (abd0 + 0.15) * (abd0 + 0.15) / 0.6)) : max(0.0, abd0) * fw;
  float dep = uPectNew.z * pk * pdn * (shp ? 1.0 : fw);
  float fea = uPectNew.w * pk * max(0.0, sin(psi)) * pa * pu;
  float rl = sd > 0.0 ? uPectNew3.z : uPectNew3.w;
  fea += (min(rl, 1.0) + max(0.0, rl - 1.0) * mix(0.6, 1.15, pv) * pu) * smoothstep(0.12, 0.8, abd0) * smoothstep(0.0, shp ? 0.5 : 0.3, pu);
  vec3 q = fishP - piv;
  if (uPectNew4.z > 0.0) q.z -= uPectNew4.z * smoothstep(0.05, 0.5, abd0) * smoothstep(0.0, 0.3, pu) * pectUV.w;
  vec3 qb = shp ? vec3(0.0, q.y, 0.0) : vec3(0.0);
  float y0 = q.y + (shp ? pectUV.y : pv) * ph;
  if (uPectNew5.z > 0.0) {
    float fe = clamp(uPectNew5.x * (1.0 - uPectNew5.y * (1.0 - pa)), 0.0, 1.0);
    q.y += uPectNew5.z * (1.0 - fe) * pu * pv * ph;
  }
  q.y -= uPectNew2.x * pk * pa * pu * pv * ph;
  mat3 Rfe = rotAxis(vec3(1.0, 0.0, 0.0), sd * fea);
  vec3 qa = vec3(q.x, y0, q.z);
  q = qa + Rfe * (q - qa);
  mat3 Rdn = rotAxis(vec3(0.0, 0.0, 1.0), dep);
  vec3 pax = uPectNew6.w > 0.5 ? normalize(vec3(uPectNew6.y, 1.0, sd * uPectNew6.z)) : normalize(vec3(0.2, 1.0, 0.0));
  mat3 Rab = rotAxis(pax, sd * abd);
  mat3 Rall = Rab * Rdn;
  fishP = piv + qb + Rall * (q - qb);
  objectNormal = Rall * (Rfe * objectNormal);
  if (uPectNew5.w > 0.5) {
    float dz = sd * (fishP.z - position.z), kz = max(0.06 * ph, 1e-5);
    if (dz < 0.0) fishP.z = position.z + sd * kz * (exp(dz / kz) - 1.0);
  }
} else if (part == 4.0) {
  float sd = sign(piv.z);
  float psi = 6.2831853 * (fs4.x + (sd > 0.0 ? 0.0 : uPect2.z)) - fw * 0.9 - 1.5707963;
  float ang = uPectRest + sw.w + fs4.y * (0.5 + 0.5 * sin(psi - uPect2.w * sin(psi)));
  ang += sd > 0.0 ? uPect2.x : uPect2.y;
  float phz = mix(0.2, 0.5, fishHash(sd * 3.1 + uFlut.w * 7.0));
  ang += uFinMove2.y + uFinCalm * uFinMove2.x * 0.36 * sin(6.2831853 * (phz * uFinMove.x + (sd > 0.0 ? 0.2 : 0.7)));
  ang -= uFinCalm * uFinMove2.z * 0.45 * finWhim((sd > 0.0 ? 0.13 : 0.57) + uFlut.w * 3.1, uFinMove.x);
  ang = max(ang, 0.0);
  R = rotAxis(normalize(vec3(0.2, 1.0, 0.0)), sd * fw * ang);
} else if (part == 5.0) {
  float sd = sign(piv.z);
  float ang = mix(-0.12, 0.55, fs4.w) + 0.04 * sin(4.4 * uTime + seed);
  R = rotAxis(vec3(1.0, 0.0, 0.0), -sd * fw * ang);
} else if ((part == 1.0 || part == 2.0) && hasPiv) {
  R = rotAxis(vec3(0.0, 0.0, 1.0), _fin.z * (1.0 - fs4.z));
} else if (part == 3.0 && hasPiv) {
  R = rotAxis(vec3(0.0, 0.0, 1.0), _fin.z * 0.22 * (1.0 - clamp(amp * 1.5, 0.0, 1.0)));
} else if (part == 6.0 && hasPiv) {
#ifdef HUMAN_FACE
  vec2 hg = eyeGaze(seed * 7.13 + uExpr2.z);
  float hside = hg.x * 0.55, hup = hg.y * 0.28, hlw = 0.0;
  if (uLookAt > 0.0) {
    vec3 d = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - piv;
    hlw = uLookAt * smoothstep(-0.1, 0.45, d.x / max(length(d), 1e-4));
    hside = mix(hside, clamp(atan(d.z, d.x), -0.6, 0.6) + hg.x * 0.1, hlw);
    hup = mix(hup, clamp(atan(d.y, length(d.xz)), -0.35, 0.35) + hg.y * 0.05, hlw);
  }
  hside += clamp((bend + uBend3.x) * uLen, -1.0, 1.0) * 0.35 * (1.0 - hlw);
  R = rotAxis(vec3(0.0, 1.0, 0.0), -hside * uEyeTurn) * rotAxis(vec3(0.0, 0.0, 1.0), hup * uEyeTurn);
#else
  float sd = sign(piv.z);
  vec2 g = eyeGaze(seed * 7.13 + (sd > 0.0 ? 0.0 : 3.7)) * (1.0 - uEyeMix);
  vec2 aim = sd > 0.0 ? uEyeAim.xy : uEyeAim.zw;
  float fwd = g.x * 0.9 + aim.x, up = g.y * 0.5 + aim.y, lw = 0.0;
  if (uLookAt > 0.0) {
    vec3 d = (inverse(modelMatrix) * vec4(cameraPosition, 1.0)).xyz - piv;
    float side = d.z * sd, hz = length(vec2(d.x, side));
    lw = uLookAt * smoothstep(0.0, 0.35, side / max(length(d), 1e-4));
    fwd = mix(fwd, clamp(atan(d.x, side), -0.65, 0.65) + g.x * 0.2, lw);
    up = mix(up, clamp(atan(d.y, hz), -0.45, 0.45) + g.y * 0.1, lw);
  }
  float yaw = (sd * fwd + clamp((bend + uBend3.x) * uLen, -1.0, 1.0) * 0.3 * (1.0 - lw) * (1.0 - uEyeMix)) * uEyeTurn;
  R = rotAxis(vec3(0.0, 1.0, 0.0), yaw) * rotAxis(vec3(1.0, 0.0, 0.0), -sd * up * uEyeTurn);
  if (uEyeSlide.x > 0.0) {
#ifdef USE_MAP
    vec2 sp = (fishP - piv).xy / uEyeSlide.x;
    float rr = dot(sp, sp);
    if (rr < 1.0) {
      vec3 m = vec3(sp, sd * sqrt(1.0 - rr));
      vec3 m2 = transpose(R) * m;
      float w = 1.0 - smoothstep(0.3, 0.46, acos(clamp(m.z * sd, -1.0, 1.0)) / 3.1415927);
      vMapUv += w * vec2(-0.5 * (m2.x - m.x) * uEyeSlide.y, -0.5 * (m2.y - m.y) * uEyeSlide.z);
    }
#endif
    if (uEyeSlide.y <= 0.0) {
      vec2 sq = (position - piv).xy / uEyeSlide.x;
      float qq = dot(sq, sq);
      if (qq < 1.0) {
        vec3 q = vec3(sq, sd * sqrt(1.0 - qq));
        vec3 q2 = transpose(R) * q;
        float wq = 1.0 - smoothstep(0.3, 0.46, acos(clamp(q.z * sd, -1.0, 1.0)) / 3.1415927);
        vModel.xy += wq * (q2.xy - q.xy) * uEyeSlide.x;
        vec2 np2 = sq + wq * (q2.xy - q.xy);
        float ln2 = length(np2);
        float lim2 = max(sqrt(qq), 0.85);
        if (ln2 > lim2) vModel.xy -= np2 * (1.0 - lim2 / ln2) * uEyeSlide.x;
      }
    }
    R = mat3(1.0);
  }
#endif
} else if (part == 7.0) {
  float sd = sign(fishP.z);
  if (uGillRimSide > 0.5 && _fin.z > 0.5) objectNormal = vec3(0.0, 0.0, sd);
  fishP.z += sd * fw * sin(uGill);
  fishP.x += fw * (1.0 - cos(uGill));
  float ga = sd * uGill * clamp(fw / (0.05 * uLen), 0.0, 1.0);
  float gc = cos(ga), gs = sin(ga);
  objectNormal = vec3(objectNormal.x * gc + objectNormal.z * gs, objectNormal.y, -objectNormal.x * gs + objectNormal.z * gc);
}
if (part == 6.0 && hasPiv) fishP = piv + (fishP - piv) * uEyeBulge.x + vec3(0.0, 0.0, sign(piv.z) * uEyeBulge.y);
if (part >= 1.0 && part <= 6.0) { fishP = piv + R * (fishP - piv); objectNormal = R * objectNormal; }
if (part == 12.0 && hasPiv) {
  float li = _fin.y, ls = clamp(_fin.z, 0.0, 1.0), sd = sign(piv.z);
  float st = uLeg.w, fo = uLeg.z;
  float hip = (li < 0.5 ? LEG_HIP.x : (li < 1.5 ? LEG_HIP.y : LEG_HIP.z)) * st + (li < 0.5 ? LEG_FOLD_HIP.x : (li < 1.5 ? LEG_FOLD_HIP.y : LEG_FOLD_HIP.z)) * fo;
  float knee = (li < 0.5 ? LEG_KNEE.x : (li < 1.5 ? LEG_KNEE.y : LEG_KNEE.z)) * st + (li < 0.5 ? LEG_FOLD_KNEE.x : (li < 1.5 ? LEG_FOLD_KNEE.y : LEG_FOLD_KNEE.z)) * fo;
  float lout = LEG_OUT * st;
  float yaw = sd * (li < 0.5 ? LEG_FOLD_YAW.x : (li < 1.5 ? LEG_FOLD_YAW.y : LEG_FOLD_YAW.z)) * fo;
  float W = clamp(uLeg.y, 0.0, 1.0);
  if (W > 0.0) {
    float p = fract(uLeg.x - 0.2 * li + (sd > 0.0 ? 0.0 : 0.5));
    const float DUTY = 0.75;
    float A = 0.3 * W, lift = 0.0;
    if (p < DUTY) hip += A * (1.0 - 2.0 * p / DUTY);
    else {
      float u = (p - DUTY) / (1.0 - DUTY);
      hip += A * (-1.0 + 2.0 * u * u * (3.0 - 2.0 * u));
      lift = sin(3.1415927 * u);
    }
    lout += 0.04 * W * lift;
    knee -= 0.3 * W * lift;
  }
  vec3 d = fishP - piv;
  vec3 n = objectNormal;
  float kb = smoothstep(0.3, 0.55, ls);
  if (kb > 0.0) {
    float ka = knee * kb, kc = cos(ka), ks = sin(ka);
    vec3 kp = d * (0.42 / max(ls, 0.42));
    vec3 e = d - kp;
    d = kp + vec3(e.x * kc - e.y * ks, e.x * ks + e.y * kc, e.z);
    n.xy = vec2(n.x * kc - n.y * ks, n.x * ks + n.y * kc);
  }
  float a = hip;
  float ac = cos(a), as_ = sin(a);
  float oa = -sd * lout, oc = cos(oa), os = sin(oa);
  d.xy = vec2(d.x * ac - d.y * as_, d.x * as_ + d.y * ac);
  d.yz = vec2(d.y * oc - d.z * os, d.y * os + d.z * oc);
  float yc = cos(yaw), ys = sin(yaw);
  d.xz = vec2(d.x * yc + d.z * ys, -d.x * ys + d.z * yc);
  fishP = piv + d;
  n.xy = vec2(n.x * ac - n.y * as_, n.x * as_ + n.y * ac);
  n.yz = vec2(n.y * oc - n.z * os, n.y * os + n.z * oc);
  n.xz = vec2(n.x * yc + n.z * ys, -n.x * ys + n.z * yc);
  objectNormal = n;
}
if (finH != 0.0 && part != 4.0 && flutter.z >= 0.0) {
  float mid = flutter.z;
  float mhz = mix(0.35, 0.8, fishHash(mid * 5.0 + uFlut.w * 11.0));
  float mph = 6.2831853 * (mhz * uFinMove.x + fishHash(mid * 3.0 + uFlut.w * 5.0));
  float side = finH > 0.0 ? 1.0 : -1.0;
  float mg = finH > 0.0 ? uFinGain.x : uFinGain.y;
  float tilt = side * (mg * uFinMove.y * (sin(mph) + 0.5 * sin(2.3 * mph + 1.1)) + uFinMove.w);
  float fhz = mix(0.2, 0.6, fishHash(mid * 9.0 + uFlut.w * 13.0));
  float fph = 6.2831853 * (fhz * uFinMove.x + fishHash(mid * 4.0 + uFlut.w * 3.0));
  float calm = finH > 0.0 ? 1.0 : uFinCalm;
  float fold = uFinMove.z + calm * mg * uFinMove2.x * (0.7 * sin(fph) + 0.3 * sin(2.6 * fph + 0.8));
  fold += calm * mg * uFinMove2.z * finWhim(mid + uFlut.w * 3.1, uFinMove.x);
  fold = clamp(fold, 0.0, 1.0);
  fold = fold * uFinMove2.w + (uFoldFull > 0.5 ? max(0.0, 1.52 - uFinMove2.w) * pow(fold, 6.0) : 0.0);
  float h = abs(finH);
  vec3 base = vec3(fishP.x, fishP.y - finH, fishP.z);
  vec2 ray = vec2(-h * sin(fold), finH * cos(fold));
  fishP = base + vec3(ray.x, ray.y * cos(tilt), ray.y * sin(tilt));
  float tc = cos(tilt), ts = sin(tilt);
  objectNormal = vec3(objectNormal.x, objectNormal.y * tc - objectNormal.z * ts, objectNormal.y * ts + objectNormal.z * tc);
}
if (flutter.x > 0.0 && (uFlut.y > 0.0 || uFlut.z > 0.0)) {
  float fsF = (uSnout - fishP.x) / uLen;
  float arg = 6.2831853 * (2.5 * uFlut.x - fsF * 2.5 - fishP.y / uLen * 1.5);
  float fa = uLen * uFlut.y * pow(flutter.x, 1.5) * (part == 4.0 ? 0.1 : 1.0);
  float fz = fa * (sin(arg) + 0.35 * sin(1.7 * arg + 1.3));
  float dz = fa * (cos(arg) + 0.6 * cos(1.7 * arg + 1.3)) * 6.2831853 * 2.5 / uLen;
  float fid = part == 4.0 ? (piv.z > 0.0 ? 0.31 : 0.77) : flutter.z;
  if (fid >= 0.0 && uFlut.z > 0.0) {
    float hz = mix(1.1, 2.3, fishHash(fid * 13.0 + uFlut.w * 31.0));
    float ph = 6.2831853 * (hz * uFlut.x + fishHash(fid * 7.0 + uFlut.w * 17.0 + 3.0) - flutter.y * 0.8 - flutter.x * 0.3);
    float W = flutter.x * (0.35 + 0.65 * flutter.y);
    float fl = uLen * uFlut.z * W * W * (part == 4.0 ? 0.6 : part == 1.0 ? uFinGain.z : part == 2.0 || part == 5.0 ? uFinGain.w : 1.0);
    fz += fl * (sin(ph) + 0.45 * sin(1.73 * ph + 2.1 + 6.2831853 * 0.37 * uFlut.x));
  }
  if (part == 4.0) fishP += objectNormal * fz;
  else {
    fishP.z += fz;
    objectNormal = normalize(vec3(objectNormal.x - dz * objectNormal.z, objectNormal.y, objectNormal.z));
  }
}
if (uRibbon.x != 0.0 && part == 1.0 && finH > 0.0 && flutter.z >= 0.0) {
  float ry = flutter.y;
  float rth = 6.2831853 * (uRibbon.y - uRibbon.z * ry);
  float ra = uLen * uRibbon.x * pow(clamp(flutter.x, 0.0, 1.0), 1.2) * smoothstep(0.0, 0.08, ry) * (1.0 - 0.5 * smoothstep(0.7, 1.0, ry));
  fishP.z += ra * sin(rth);
  float rdz = ra * cos(rth) * 6.2831853 * uRibbon.z / (0.79 * uLen);
  objectNormal = normalize(vec3(objectNormal.x - rdz * objectNormal.z, objectNormal.y, objectNormal.z));
}
float jw = part == 8.0 || part == 11.0 ? 1.0 : part == 0.0 ? jaw.x : 0.0;
if (jw > 0.0) {
  float ja = (uMouthClose - min(uMouth, uMouthClose + 0.35)) * jw;
  if (ja != 0.0) {
    vec2 hp = fishP.xy - uMouthShape.xy;
    float jc = cos(ja), js = sin(ja);
    fishP.xy = uMouthShape.xy + vec2(hp.x * jc - hp.y * js, hp.x * js + hp.y * jc);
    objectNormal.xy = vec2(objectNormal.x * jc - objectNormal.y * js, objectNormal.x * js + objectNormal.y * jc);
  }
}
if (part == 9.0) {
  float uo = clamp(uMouth / uMouthUpper2.y, 0.0, 1.0);
  float ua = uMouthUpper2.x * uo * uo - uMouthUpper.z;
  fishP.xy += vec2(0.94, -0.34) * uMouthUpper2.w * uo * uo;
  vec2 hp = fishP.xy - uMouthUpper.xy;
  float uc = cos(ua), us = sin(ua);
  fishP.xy = uMouthUpper.xy + vec2(hp.x * uc - hp.y * us, hp.x * us + hp.y * uc);
  objectNormal.xy = vec2(objectNormal.x * uc - objectNormal.y * us, objectNormal.x * us + objectNormal.y * uc);
}
if (uBreathe.x != 0.0 && uMouthShape.x != 0.0) {
  float bs = (uSnout - position.x) / uLen;
  float bw = smoothstep(0.02, 0.11, bs) * (1.0 - smoothstep(0.16, 0.27, bs));
  float bl = smoothstep(uMouthShape.y + 0.05 * uLen, uMouthShape.y - 0.03 * uLen, position.y);
  float bb = uBreathe.x * uLen * bw;
  fishP.z += sign(position.z) * smoothstep(0.0, 0.004 * uLen, abs(position.z)) * bb * (0.45 + 0.55 * bl);
  fishP.y -= 0.7 * bb * bl;
}
float fs = (uSnout - fishP.x) / uLen;
if (uNeck.x != 0.0) {
  float psi = -uNeck.x * smoothstep(uNeck.y, uNeck.z, fs);
  float S = neckInt(fs, uNeck.y, uNeck.z);
  float nc = cos(psi), ns = sin(psi);
  fishP.x += uLen * 0.5 * uNeck.x * uNeck.x * S + fishP.z * ns;
  fishP.z = -uLen * uNeck.x * S + fishP.z * nc;
  objectNormal = vec3(objectNormal.x * nc + objectNormal.z * ns, objectNormal.y, -objectNormal.x * ns + objectNormal.z * nc);
}
float fd = (lieH(fs + 0.002, cyc, amp) - lieH(fs - 0.002, cyc, amp)) / 0.004 * (-1.0 / uLen);
float bx = (fs - 0.35) * uLen;
if (part > 9.5 && part < 11.5) {
  float bs = _fin.z;
  float bc = cyc - 0.3 * bs * bs;
  float f0 = max(fs, 0.0);
  float bh = lieH(f0, bc, amp) + (lieH(f0 + 0.004, bc, amp) - lieH(f0, bc, amp)) / 0.004 * (fs - f0);
  float bx0 = (f0 - 0.35) * uLen;
  fishP.z += bh + 0.5 * bend * bx0 * bx0 + bend * bx0 * (fs - f0) * uLen * (1.0 - 0.25 * bs * bs);
  float bd = smoothstep(0.0, 0.08, amp) * bs * bs;
  fishP.y += 0.04 * uLen * bd;
  fishP.x -= 0.03 * uLen * bd;
} else
fishP.z += lieH(fs, cyc, amp) + 0.5 * bend * bx * bx;
if (uRay.x != 0.0) {
  float ry = abs(position.y) / uRay.y;
  float rw = smoothstep(0.18, 1.0, ry) * min(ry, 1.3);
  float rk = 1.0 - smoothstep(uRayEnd - 0.1, uRayEnd, fs);
  float rth = 6.2831853 * (uRay.w - uRay.z * fs);
  float rz = uLen * uRay.x * rw * rk * sin(rth);
  fishP.z += rz;
  float e = 0.02;
  float ry2 = ry + e;
  float rw2 = smoothstep(0.18, 1.0, ry2) * min(ry2, 1.3);
  float dzdy = uLen * uRay.x * (rw2 - rw) / (e * uRay.y) * rk * sin(rth) * sign(position.y);
  float dzdx = uLen * uRay.x * rw * rk * cos(rth) * 6.2831853 * uRay.z / uLen;
  objectNormal = normalize(vec3(objectNormal.x - dzdx * objectNormal.z, objectNormal.y - dzdy * objectNormal.z, objectNormal.z));
}
if (uBend2.x != 0.0) {
  float tx = max(0.0, fs - uBend2.y) * uLen;
  fishP.z += 0.5 * uBend2.x * tx * tx;
}
if (part == 3.0 && uBreathe.y != 0.0) {
  float tw = clamp(flutter.x, 0.0, 1.0);
  fishP.z += uBreathe.y * uLen * amp * (uEnv.x + uEnv.y + uEnv.z) * tw * tw * cos(6.2831853 * (fs / uLam - cyc));
}
fd += bend * bx * (-1.0);
if (uBend2.x != 0.0) fd -= uBend2.x * max(0.0, fs - uBend2.y) * uLen;
float sx = 0.35 * uLen;
fishP.z += 0.5 * uNeck.w * (bx * bx - sx * sx);
fd -= uNeck.w * bx;
objectNormal = normalize(vec3(objectNormal.x - fd * objectNormal.z, objectNormal.y, objectNormal.z));
if (uBend3 != vec4(0.0)) {
  float ds3 = (fs - 0.35) / 8.0;
  float th3 = 0.0;
  vec2 c3 = vec2(0.0);
  for (int i = 0; i < 8; i++) {
    float t3 = clamp((0.35 + (float(i) + 0.5) * ds3 - 0.15) / 0.25, 0.0, 3.0);
    float k3 = t3 < 1.0 ? mix(uBend3.x, uBend3.y, t3) : t3 < 2.0 ? mix(uBend3.y, uBend3.z, t3 - 1.0) : mix(uBend3.z, uBend3.w, t3 - 2.0);
    float dth = k3 * ds3 * uLen;
    float thm = th3 + 0.5 * dth;
    c3 += vec2(-cos(thm), sin(thm)) * ds3 * uLen;
    th3 += dth;
  }
  float a3 = fishP.x - (uSnout - fs * uLen);
  float b3 = fishP.z;
  float cth = cos(th3), sth = sin(th3);
  fishP.x = uSnout - 0.35 * uLen + c3.x + a3 * cth + b3 * sth;
  fishP.z = c3.y - a3 * sth + b3 * cth;
  objectNormal = vec3(objectNormal.x * cth + objectNormal.z * sth, objectNormal.y, -objectNormal.x * sth + objectNormal.z * cth);
}
if (uRodS.x > 0.0 && fs < uRodS.x) {
  vec2 yz = fishP.yz;
  vec2 nyz = objectNormal.yz;
  if (uTwist.x != 0.0) {
    float tw = uTwist.x * (1.0 - smoothstep(uTwist.y, uTwist.z, fs));
    float tc = cos(tw), tsn = sin(tw);
    yz = vec2(yz.x * tc - yz.y * tsn, yz.x * tsn + yz.y * tc);
    nyz = vec2(nyz.x * tc - nyz.y * tsn, nyz.x * tsn + nyz.y * tc);
  }
  int j = fs >= uRodS.y ? 0 : fs >= uRodS.z ? 1 : fs >= uRodS.w ? 2 : 3;
  float sj = j == 0 ? uRodS.x : j == 1 ? uRodS.y : j == 2 ? uRodS.z : uRodS.w;
  float u = (sj - fs) * uLen;
  vec3 lp = vec3(u, yz);
  vec3 ln = vec3(objectNormal.x, nyz);
  vec3 K = j < 3 ? uRodK[j] : vec3(0.0);
  float k = length(K.yz);
  if (k * u > 1e-5) {
    vec2 dr = K.yz / k;
    float th = k * u;
    float ac = cos(th), asn = sin(th);
    float aa = dot(yz, dr), aq = -yz.x * dr.y + yz.y * dr.x;
    float a2 = (1.0 - ac) / k + aa * ac;
    lp = vec3(asn / k - aa * asn, a2 * dr.x - aq * dr.y, a2 * dr.y + aq * dr.x);
    float na = dot(nyz, dr), nq = -nyz.x * dr.y + nyz.y * dr.x;
    float na2 = objectNormal.x * asn + na * ac;
    ln = vec3(objectNormal.x * ac - na * asn, na2 * dr.x - nq * dr.y, na2 * dr.y + nq * dr.x);
  }
  if (j > 0) {
    vec4 q = uRodQ[j - 1];
    lp = lp + 2.0 * cross(q.xyz, cross(q.xyz, lp) + q.w * lp) + uRodO[j - 1];
    ln = ln + 2.0 * cross(q.xyz, cross(q.xyz, ln) + q.w * ln);
  }
  fishP = vec3(uSnout - uRodS.x * uLen, 0.0, 0.0) + lp;
  objectNormal = ln;
}
#ifndef FISH_INSTANCED
if (uPathOn > 0.5) {
  float ps = (uSnout - fishP.x) / uLen * 31.0;
  float pc = clamp(ps, 0.0, 30.999);
  int pi = int(floor(pc));
  float pt = pc - float(pi);
  vec3 P0 = texelFetch(uPathTex, ivec2(max(pi - 1, 0), 0), 0).xyz;
  vec3 P1 = texelFetch(uPathTex, ivec2(pi, 0), 0).xyz;
  vec3 P2 = texelFetch(uPathTex, ivec2(pi + 1, 0), 0).xyz;
  vec3 P3 = texelFetch(uPathTex, ivec2(min(pi + 2, 31), 0), 0).xyz;
  if (pi == 0) P0 = 2.0 * P1 - P2;
  if (pi + 2 > 31) P3 = 2.0 * P2 - P1;
  vec3 ca = -P0 + P2, cb = 2.0 * P0 - 5.0 * P1 + 4.0 * P2 - P3, cc = -P0 + 3.0 * P1 - 3.0 * P2 + P3;
  vec3 C = P1 + 0.5 * pt * (ca + pt * (cb + pt * cc));
  vec3 T = -normalize(ca + pt * (2.0 * cb + 3.0 * pt * cc));
  C += T * (pc - ps) * (uLen / 31.0);
  vec3 S0 = mix(texelFetch(uPathTex, ivec2(pi, 1), 0).xyz, texelFetch(uPathTex, ivec2(pi + 1, 1), 0).xyz, pt);
  vec3 Sd = normalize(S0 - T * dot(S0, T));
  vec3 U = cross(Sd, T);
  fishP = C + fishP.y * U + fishP.z * Sd;
  objectNormal = objectNormal.x * T + objectNormal.y * U + objectNormal.z * Sd;
}
#endif
`;
