// Where a fish of the sea life is and which way it heads, in its vertex shader, from its FISH_INST numbers and the clock (species.ts): its
// group's path round a point, its place in the group and a little wander of its own; a hunter's rose through its bait; the bait milling round
// the ball's axis, squeezed as a hunter comes and parted round its way. And how much of it is drawn at one of its levels of detail. Both
// materials have it: our own models' (index.ts fishMaterial) and the fish kit's (kitFish.ts). The kernel works out the same place for itself
// to say which fish go to which level (wasm/accra-sea/src/life.rs `pose`).
import type * as THREE from 'three';
import { FISH_FADE, HUNTERS_AT, ROLE_AT } from './species';

/** what the shader is told: the clock; `uFishLod`: where all of it ends (m), the fade there (m); `uFishPx`: how many of its own lengths off each of the kit's first three levels ends, and 1 for one
 *  level alone at any distance; `uFishTop`: no shoal goes over this height, which is half a metre
 *  under the sea's surface; `uLeaps`: who leaps (its own phase) and how high the sea's water stands over its mean where it goes out and where it
 *  falls back (m): the kernel's Leaps; `uFishClear`: seen into through a sheet that is drawn before the fish (Low and Medium): how fast that
 *  hides them (1/m); 0: nothing does */
export interface FishUniforms { uSeaT: { value: number }; uFishLod: { value: THREE.Vector2 }; uFishPx: { value: THREE.Vector4 }; uFishTop: { value: number }; uLeaps: { value: Float32Array }; uFishClear: { value: number } }
/** as many at once (life.rs LEAPS) */
export const LEAPS = 6;
/** the uniforms every one of the fish's vertex shaders reads */
export const fishTold = (u: FishUniforms) => ({ uSeaT: u.uSeaT, uFishLod: u.uFishLod, uFishPx: u.uFishPx, uFishTop: u.uFishTop, uLeaps: u.uLeaps });

export const FISH_HEAD = `
  attribute vec4 aFA; attribute vec4 aFB; attribute vec4 aFC; attribute vec4 aFD;
  uniform float uSeaT; uniform vec2 uFishLod; uniform vec4 uFishPx; uniform float uFishTop; uniform vec3 uLeaps[${LEAPS}];
  // a fish, worked out: where, its heading, how fast it swims (m/s) and turns (rad/s, to its left over 0), how hard it goes (0 as it cruises),
  // its kind; whether it is not to be drawn here
  vec3 fPos, fFwd; float fSpeed, fTurn, fHard, fSpI, fLen; bool fCull;
  // out of the water in a leap (0 to 1), and how far over on its side then (rad)
  // (fWet: how high the drawn water stands where it leaps, 1e9 for one that does not)
  float fAir, fRoll, fWet;
  // a group's path round its point, its rate of change and that one's
  vec3 fPath(float a, vec3 c, float R, float bob, float ph) {
    return c + vec3(R * (cos(a) + 0.25 * cos(2.0 * a + ph)), bob * sin(1.3 * a + ph * 2.0), R * (0.75 * sin(a) + 0.25 * sin(2.0 * a + 1.7))); }
  vec3 fPathD(float a, float R, float bob, float ph) {
    return vec3(R * (-sin(a) - 0.5 * sin(2.0 * a + ph)), bob * 1.3 * cos(1.3 * a + ph * 2.0), R * (0.75 * cos(a) + 0.5 * cos(2.0 * a + 1.7))); }
  vec2 fPathDD(float a, float R, float ph) { return R * vec2(-cos(a) - cos(2.0 * a + ph), -0.75 * sin(a) - sin(2.0 * a + 1.7)); }
  // a predator round its bait ball: a four-petalled rose through it, turned by rot, rising to it from below; and its rate of change with the angle
  void fRose(float th, float rot, float A, float vA, out vec3 p, out vec3 d) {
    float c2 = cos(2.0 * th), s2 = sin(2.0 * th), r = A * c2, dr = -2.0 * A * s2, cr = cos(th + rot), sr = sin(th + rot);
    p = vec3(r * cr, -vA * c2 * c2, r * sr);
    d = vec3(dr * cr - r * sr, 2.0 * vA * sin(4.0 * th), dr * sr + r * cr); }
  // how much of it is drawn at this level (FISH_LEVEL of the four), a distance off: the level before going out as this one comes in
  vec2 fEnds(float len) {
    return vec2(FISH_LEVEL > 0 ? len * uFishPx[max(FISH_LEVEL - 1, 0)] : 0.0, FISH_LEVEL < 3 ? len * uFishPx[clamp(FISH_LEVEL, 0, 2)] : uFishLod.x);
  }
  float fWeight(float d, vec2 e) {
    if (uFishPx.w > 0.5) return 1.0;
    float a = e.x > 0.0 ? smoothstep(e.x * ${(1 - FISH_FADE).toFixed(3)}, e.x, d) : 1.0;
    float b = FISH_LEVEL < 3 ? smoothstep(e.y * ${(1 - FISH_FADE).toFixed(3)}, e.y, d) : 0.0;
    return a * (1.0 - b) * (1.0 - smoothstep(uFishLod.x - uFishLod.y, uFishLod.x, d));
  }
  // a leap (aFD: where its water stands, if that is inland; how high; how often): how long it is into it (s), how long it drives up from its
  // depth, how long it flies (s), and how fast it comes out (m/s)
  float fWater() { return aFD.z < 0.0 ? aFD.x : uFishTop + 0.5; }
  vec4 fLeapAt(float fT) {
    float T = abs(aFD.z), v = sqrt(19.62 * aFD.y);
    return vec4(fract(fT / T + aFC.w * 0.15915494) * T, max(0.25, 2.0 * (fWater() - aFA.y - aFC.y) / v), v / 4.905, v); }
  // how high the drawn water stands over that where it goes out, and where it falls back (m)
  vec2 fWaves() {
    vec2 w = vec2(0.0);
    if (aFD.z > 0.0) for (int k = 0; k < ${LEAPS}; k++) if (uLeaps[k].x == aFC.w) w = uLeaps[k].yz;
    return w; }
  // it gathers way going up, flies as anything thrown does, and sinks back to its depth; what it has gained on its shoal it lets go again
  void fLeap(float fT) {
    vec4 L = fLeapAt(fT);
    float r = L.y, air = L.z, v = L.w, go = 0.8 * v, u = L.x, W = fWater(), on, up = 0.0, ahead = 0.0;
    vec2 wave = W + fWaves();
    if (u > 2.0 * r + air + 16.0) return;
    fWet = u > 2.0 * r + air ? 1e9 : mix(wave.x, wave.y, clamp((u - r) / air, 0.0, 1.0));
    if (u < r) { float s = u / r; on = 0.5 * go * r * s * s; fPos.y = mix(fPos.y, wave.x, s * s); up = v * s; ahead = go * s; }
    else if (u < r + air) {
      float q = u - r;
      on = go * (0.5 * r + q); fPos.y = mix(wave.x, wave.y, q / air) + v * q - 4.905 * q * q; up = v - 9.81 * q; ahead = go;
      fAir = sin(3.14159265 * q / air);
      fRoll = 0.7 * sin(9.0 * q + aFC.w) * fAir;
    } else if (u < 2.0 * r + air) { float s = (u - r - air) / r; on = go * (0.5 * r + air + r * (s - 0.5 * s * s)); fPos.y = mix(fPos.y, wave.y, (1.0 - s) * (1.0 - s)); up = -v * (1.0 - s); ahead = go * (1.0 - s); }
    else on = go * (r + air) * (1.0 - smoothstep(0.0, 16.0, u - 2.0 * r - air));
    vec3 level = normalize(vec3(fFwd.x, 0.0, fFwd.z));
    fPos += level * on;
    fFwd = normalize(fFwd * fSpeed + level * ahead + vec3(0.0, up, 0.0));
    fHard = max(fHard, min(1.0, ahead / go));
    fSpeed += ahead; fTurn *= 1.0 - ahead / go;
  }
  void fishSwims(float fT) {
    float fR = max(aFA.w, 1.0), fOm = aFB.x, fPh = aFB.y;
    float code = aFD.w, role = mod(floor(code / ${ROLE_AT}.0), 4.0), hunters = floor(code / ${HUNTERS_AT}.0);
    fLen = aFB.w; fSpI = mod(code, ${ROLE_AT}.0); fHard = 0.0; fAir = 0.0; fRoll = 0.0; fWet = 1e9; fTurn = 0.0; fFwd = vec3(1.0, 0.0, 0.0);
    // first where it is roughly (its place on its group's path, or its ball's middle) and how far from there it can be: none of the rest is
    // worked out for a fish out of this level's band, or behind the camera
    float a0 = fOm * fT + fPh + (role < 0.5 ? aFC.x / fR * sign(fOm) : 0.0);
    vec3 at = fPath(a0, aFA.xyz, fR, role < 0.5 ? aFB.z : 0.25, fPh);
    float reach = fLen + (role < 0.5 ? abs(aFC.y) + abs(aFC.z) + 0.5 + (aFD.y > 0.0 ? 9.0 : 0.0) : role < 1.5 ? aFC.x + abs(aFC.y) + 0.15 * aFD.x : aFD.x + 1.0);
    float off = distance(cameraPosition, at);
    vec2 e = fEnds(fLen);
    vec3 ahead = -vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    fCull = FISH_LEVEL >= 0 && ((uFishPx.w < 0.5 && (off + reach < e.x * ${(1 - FISH_FADE).toFixed(3)} || off - reach > min(e.y, uFishLod.x))) || dot(at - cameraPosition, ahead) < -reach);
    fPos = at;
    if (fCull) return;
    if (role < 0.5) {
      // a shoal's or a lone fish: where it is on its group's path, earlier for those behind (x: m forward)
      vec3 v = fPathD(a0, fR, aFB.z, fPh) * fOm;
      // (its heading: along the path, never steeper than it is level)
      float h = length(v.xz) + 0.001;
      vec2 acc = fPathDD(a0, fR, fPh) * fOm * fOm;
      fTurn = (v.z * acc.x - v.x * acc.y) / (h * h);
      // (one held alone for a look all but stands: its speed is said)
      fSpeed = abs(fOm) * fR + (aFD.y > 0.0 ? 0.0 : aFD.x);
      fFwd = normalize(vec3(v.x + 0.001, clamp(v.y, -0.5 * h, 0.5 * h), v.z));
      vec3 s = normalize(cross(fFwd, vec3(0.0, 1.0, 0.0))), u = cross(s, fFwd);
      // its own wander about its place, and its heading turned with it
      fPos = at + s * (aFC.z + 0.35 * sin(fT * 0.71 + aFC.w)) + u * (aFC.y + 0.15 * sin(fT * 0.53 + aFC.w * 1.7));
      fPos.y = min(fPos.y, uFishTop - 0.3 * fLen);
      fFwd = normalize(fFwd + s * 0.18 * cos(fT * 0.71 + aFC.w));
      if (aFD.y > 0.0) fLeap(fT);
      return;
    }
    // a chase: the ball's middle on its slow path; the predators' rose (reach, turn rate, phase) round it
    float A = aFD.x, w = aFD.y, phi = aFD.z, vA = aFB.z;
    vec3 C = at, CV = fPathD(a0, fR, 0.25, fPh) * fOm, rp, rd;
    if (role > 1.5) {
      float j = aFC.x, th = w * fT + phi + j * 1.9, rot = phi * 1.7 + j * 0.8;
      vec3 q, on;
      fRose(th + 0.04, rot, A, vA, q, on);
      fRose(th, rot, A, vA, rp, rd);
      fPos = C + rp + vec3(0.0, aFC.y, 0.0);
      vec3 v = rd * w + CV;
      on = on * w + CV;
      float h = length(v.xz) + 0.001;
      fFwd = normalize(vec3(v.x + 0.001, clamp(v.y, -0.6 * h, 0.6 * h), v.z));
      fTurn = (v.z * on.x - v.x * on.z) / (h * h) * w / 0.04;
      fSpeed = 1.6 * A * abs(w);
      // (a hard beat through the ball, easing at the turns)
      fHard = 0.6 * smoothstep(0.4 * A * w, 1.6 * A * w, length(rd * w)) - 0.2;
      return;
    }
    // the bait: milling round the ball's axis; the ball squeezed as a predator comes, parted round its path
    float rh = aFC.x, spin = 1.1 / max(rh, 0.35), th = aFC.z + spin * fT, rf = 0.2 * A, nearP = 0.0, flee = 0.0;
    vec3 o = vec3(cos(th) * rh, aFC.y, sin(th) * rh), fw = vec3(-sin(th), 0.0, cos(th)), push = vec3(0.0);
    for (int k = 0; k < 7; k++) {
      if (float(k) >= hunters) break;
      float pk = float(k);
      fRose(w * fT + phi + pk * 1.9, phi * 1.7 + pk * 0.8, A, vA, rp, rd);
      vec3 H = normalize(rd * w + CV + vec3(0.0, 1e-4, 0.0)), d = o - rp;
      nearP = max(nearP, 1.0 - smoothstep(rf, 3.5 * rf, length(rp)));
      float al = dot(d, H);
      vec3 pp = d - H * al;
      float pr = length(pp), wk = (1.0 - smoothstep(0.0, rf, pr)) * (1.0 - smoothstep(0.4 * rf, 2.0 * rf, abs(al - 0.3 * rf)));
      vec3 pn = pr > 1e-3 ? pp / pr : vec3(0.0, 1.0, 0.0);
      push += pn * wk * rf * 0.75;
      fw += (pn * 2.5 + H * 0.6) * wk;
      flee = max(flee, wk);
    }
    fPos = C + o * (1.0 - 0.28 * nearP) + push;
    fFwd = normalize(fw + vec3(0.0, 1e-4, 0.0));
    fSpeed = max(0.6, spin * rh);
    fTurn = -spin * (1.0 - flee);
    fHard = 0.8 * flee;
  }`;

/** in `main`, first: the fish worked out, `vSeaW` how much of it shows here, `fRot` the way it is turned */
export const FISH_MAIN = `
  fishSwims(uSeaT);
  vec3 fSide = normalize(cross(fFwd, vec3(0.0, 1.0, 0.0)));
  mat3 fRot = mat3(fFwd, cross(fSide, fFwd), fSide);
  if (fRoll != 0.0) { float c = cos(fRoll), s = sin(fRoll); fRot = mat3(fFwd, fRot[1] * c + fRot[2] * s, fRot[2] * c - fRot[1] * s); }
  vSeaW = fCull ? 0.0 : fWeight(distance(cameraPosition, fPos), fEnds(fLen));`;

/** the pixels of a level left out as it goes: the next one's are those (index.ts slDither) */
export const FISH_THIN = '{ float n = slDither(); if ((FISH_LEVEL % 2 > 0 ? 1.0 - n : n) >= vSeaW) discard; }';
