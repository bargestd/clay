// Rain on what it lands on (Quality.rainWet; Kobina, 24 Dec 2026: "no objects around collecting droplets. no ground showing rain drops
// and getting wetter over time"). One piece for every material, reached through wetPatch (materials.ts), so a surface that goes wet
// today takes this in place of the one even gloss:
//
// - ground: single dark spots where drops fell, then more of them till they join, then dark all over, then a film that shines, then water
//   standing in the hollows with each drop's ring in it. Drying goes back through it, the high places first and the hollows last, without
//   the spots.
// - things (`thing`: the boats, the goods, a car): beads that sit where they fell, grow, and on a steep side break loose, run down in
//   stops and starts and wipe a way clear behind them; a film with rings on what lies flat. In the thing's own frame, so they go with it.
//
// It goes by two numbers the weather keeps (src/render/weather.ts): how hard it rains and how long it has. Every place is told by whole
// numbers counted from the city's middle and hashed, so nothing repeats at any distance, and spots finer than a pixel become their share
// of it. A ground's shader may ask rwGround itself (the sand does, for its own way of going wet) and say so in rwOwn.
//
// Cost: `level` 0: no line of it in any program (wetPatch as it was). Else nothing while it is dry (one branch); wet, 12 hashes a ground
// pixel for the hollows, 3 for the spots while they show (near the eye alone), 2 for the rings; a thing's 2 to 4. No textures: the
// terrain has none to spare. One set of uniforms for all, set once a frame.
import * as THREE from 'three';

let level = 0;
/** Quality.rainWet, before the first material is made: 0 none, 1 the ground's spots, film and hollows, and beads that sit; 2 and the runs and the rings */
export const setRainWet = (n: number): void => { level = n; };
export const rainWet = (): number => level;

/** x how hard it rains (0..1), y how much has fallen (s of the heaviest rain), z 1 while it dries, w the clock (s) */
const uRain = { value: new THREE.Vector4(0, 0, 0, 0) };
/** where the eye is within its 64 m of the world (w: how far the sky has gone to the rain's grey, 0..1), and which 64 m those are.
 *  (Four noughts: three makes a Vector4's last one 1, and the ground began under a rain sky, its light grey for the first seconds: 25 Dec 2026) */
const uRainAt = { value: new THREE.Vector4(0, 0, 0, 0) }, uRainIs = { value: new THREE.Vector3() };
let hard = 0.6, most = 0;
/** a frame: how hard it rains and how long it has (Weather `state.rain`, `rained`), the clock, the eye; `dt` s on */
export function rainFrame(rain: number, rained: number, clock: number, eye: THREE.Vector3, dt: number): void {
  if (level === 0) return;
  // (harder or lighter comes in over some seconds: what has fallen is not made more by the next drop)
  if (rain > 0) hard += (rain - hard) * (rained < 2 ? 1 : Math.min(1, dt / 6));
  const u = uRain.value, fell = rained * (0.12 + 0.88 * hard);
  most = rained <= 0 ? 0 : Math.max(most, fell);
  const dries = rain <= 0 && most > 70 ? 1 : 0;
  u.set(rain, fell, u.z + (dries - u.z) * Math.min(1, dt / 2.5), clock % 4096);
  const p = eye, a = uRainAt.value, i = uRainIs.value;
  i.set(Math.floor(p.x / 64), Math.floor(p.y / 64), Math.floor(p.z / 64));
  // (as weather.ts greys the haze and the sky it draws)
  a.set(p.x - i.x * 64, p.y - i.y * 64, p.z - i.z * 64, a.w + (Math.min(1, rain * 3) - a.w) * Math.min(1, dt));
  if (a.w < 0.002) a.w = 0;
}
/** the same numbers and the ground's own words, for a pass that asks where water stands and how it is ruffled (poolMirror.ts) */
export const rainUniforms = { uRain, uRainAt, uRainIs };
export const rainPars = (): string => PARS.replace('@', String(level));
/** water stands in the hollows from here on (rwGround's own number) */
export const RAIN_POOLS = 210;
/** how much has fallen, for whoever draws what the rain does elsewhere (the drops that strike, the drips) */
export const rainFallen = (): number => uRain.value.y;
/** the same in words, for a panel */
export const rainStage = (): string => { const w = uRain.value.y, d = uRain.value.z > 0.5; return w <= 0 ? 'Dry' : w < 45 ? (d ? 'Damp in the low places' : 'Single dark spots, joining') : w < 130 ? (d ? 'Drying from the high places down' : 'Dark all over') : w < 300 ? 'A film of water, shining' : 'Water standing in the hollows'; };

const PARS = /* glsl */ `
  #define RAIN_WET @
  uniform vec4 uRain, uRainAt; uniform vec3 uRainIs;
  vec3 rwUp = vec3(0.0);  // the ground's own way up, smooth from triangle to triangle, where its shader has it
  float rwOwn = 0.0;      // how much of the pixel has gone wet by its own shader
  float rwRuns = 0.0;     // how surely water runs off it and never stands: what the waves plane
  float rwPool = 0.0;     // how much of it stands under water (what the sky and the things about are mirrored in)
  float rwDeep = 0.0, rwRim = 0.0;      // rwGround's: how deep that water is, 0..1; the soaked ground round it
  vec3 rwHash(ivec3 a) { uvec3 v = uvec3(a) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3(v >> 8u) / 16777216.0; }
  float rwNoise(vec2 p, int n) {
    vec2 q = p * (float(n) / 64.0), c = floor(q), f = q - c; f = f * f * (3.0 - 2.0 * f);
    ivec2 i = ivec2(c) + ivec2(uRainIs.xz) * n;
    return mix(mix(rwHash(ivec3(i, n)).x, rwHash(ivec3(i + ivec2(1, 0), n)).x, f.x), mix(rwHash(ivec3(i + ivec2(0, 1), n)).x, rwHash(ivec3(i + ivec2(1, 1), n)).x, f.x), f.y);
  }
  /** how level a face is: water stands on what falls a hand in a stride, not on a dune's side (there it was a mirror stood on edge) */
  float rwLies(vec3 g) { return smoothstep(0.984, 0.9985, abs(g.y)); }
  /** how high the ground is in its small way, 0 a hollow's floor to 1 */
  float rwHigh(vec2 p) { return clamp((0.5 * rwNoise(p, 13) + 0.32 * rwNoise(p, 41) + 0.18 * rwNoise(p, 127) - 0.5) * 1.75 + 0.5, 0.0, 1.0); }
  /** the spots drops have left on what was dry: how much of the pixel is under one; px: how wide it is (m) */
  float rwSpots(vec2 p, float W, float px) {
    float dry = 1.0;
    // (five sizes of cell, each row of them pushed along by its own part, the rows of every other size the other way: in plain cells the
    // spots stood in ranks as they filled the ground)
    for (int k = 0; k < 5; k++) {
      int n = k == 0 ? 1536 : k == 1 ? 2176 : k == 2 ? 2816 : k == 3 ? 3712 : 4864;
      float s = 64.0 / float(n), on = 0.3 + 0.16 * float(k), r0 = s * 0.18, fine = smoothstep(r0 * 1.1, r0 * 0.45, px);
      float much = on * clamp(W / 45.0, 0.0, 1.0) * 5.2 * r0 * r0 / (s * s);
      if (fine > 0.0) {
        bool turn = (k & 1) == 1; vec2 q = turn ? p.yx / s : p / s; ivec2 at = (turn ? ivec2(uRainIs.zx) : ivec2(uRainIs.xz)) * n;
        q.x += rwHash(ivec3(int(floor(q.y)) + at.y, 77, k)).x * 16.0;
        vec2 c = floor(q); ivec2 i = ivec2(c) + at;
        vec3 h = rwHash(ivec3(i, 900 + k)); float g = fract(h.x * 17.3 + h.y * 5.9), born = h.z * 45.0, age = W - born, m = 0.0;
        if (g < on && age > 0.0) {
          // (a splat, not a disc: its edge goes in and out; it soaks outward for a while)
          float big = r0 * (0.6 + 0.8 * fract(g * 31.7)) * (1.0 + 0.5 * (1.0 - exp(-age * 0.07))), room = min(big * 1.25 / s, 0.49);
          vec2 d = (q - c - mix(vec2(room), vec2(1.0 - room), h.xy)) * s; float a = atan(d.y, d.x), e = max(px, 0.0008);
          // (longer one way than the other, and no two edges alike: with one wave round all of them they were small flowers)
          vec3 w = fract(vec3(h.x * 91.7, h.y * 57.3, g * 133.1));
          float r = big * (1.0 + 0.16 * w.x * sin(a * 2.0 + h.x * 40.0) + 0.12 * w.y * sin(a * 3.0 + h.y * 60.0) + 0.09 * w.z * sin(a * 7.0 + h.z * 50.0) + 0.05 * sin(a * 13.0 + g * 90.0));
          m = smoothstep(r + e, r - e, length(d)) * smoothstep(0.0, 1.2, age);
        }
        much = mix(much, m, fine);
      }
      dry *= 1.0 - clamp(much, 0.0, 1.0);
    }
    return 1.0 - dry;
  }
  /** the ground at p (m within the eye's 64): how dark it has gone, the film on it, the water standing on it; lies: how level it is; high: rwHigh's or the ground's own */
  vec3 rwGround(vec2 p, float px, float lies, float high) {
    float W = uRain.y, all_ = smoothstep(48.0 + 50.0 * high, 78.0 + 70.0 * high, W), back = smoothstep(90.0 * high, 90.0 * high + 32.0, W);
    float dark = mix(all_ < 1.0 ? max(all_, rwSpots(p, W, px)) : 1.0, back, uRain.z);
    float film = smoothstep(125.0 + 110.0 * high, 215.0 + 170.0 * high, W) * mix(0.35, 1.0, lies);
    // (a third of level ground at the most: at two thirds the land behind the beach was a lake)
    float to = 0.1 + 0.29 * smoothstep(230.0, 1300.0, W) + 0.04 * smoothstep(1300.0, 1800.0, W), dep = to - high, e = 0.02 + min(px * 0.12, 0.12), stands = smoothstep(${RAIN_POOLS}.0, ${RAIN_POOLS + 50}.0, W) * smoothstep(0.55, 0.9, lies);
    // (thin at its edge and deeper inside, with a hand or two of soaked ground round it: cut off in a line, it was a sheet of grey paper laid there)
    rwDeep = smoothstep(0.0, 0.17, dep); rwRim = smoothstep(-0.16, 0.0, dep) * stands;
    return vec3(dark, max(film, rwRim), smoothstep(-0.4 * e, 1.6 * e, dep) * stands);
  }
  /** the rings drops make on standing water at p: how it slopes there, two and a half times over (its light and dark on what lies under it; a mirror takes 0.4 of it) */
  vec2 rwRings(vec2 p, float px) {
    vec2 g = vec2(0.0);
  #if RAIN_WET > 1
    // (further off a ring is drawn as wide as it can still be seen, and lower; a third size of them, wider, from the heavy drops)
    float near_ = smoothstep(0.016, 0.006, px), th = max(0.0042, px * 0.62), low = 0.55 * pow(0.0042 / th, 0.6);
    if (near_ > 0.0 && uRain.x > 0.0) for (int k = 0; k < 3; k++) {
      int n = k == 0 ? 512 : k == 1 ? 704 : 304; float s = 64.0 / float(n); float seen = smoothstep(s * 0.075, s * 0.03, px); if (seen <= 0.0) continue;      // (past where one can be told from the next they were chop on a sea)
      vec2 q = p / s, c = floor(q); ivec2 i = ivec2(c) + ivec2(uRainIs.xz) * n;
      float t = uRain.w * 1.9 + rwHash(ivec3(i, 40 + k)).x * 8.0, age = fract(t); vec3 h = rwHash(ivec3(i, 60 + k + 7 * int(t)));
      if (h.z > (k == 2 ? 0.1 + 0.5 * uRain.x : 0.06 + 0.4 * uRain.x)) continue;
      vec2 d = (q - c - 0.35 - 0.3 * h.xy) * s; float l = length(d), w = (l - age * s * 0.4) / th;
      g += d / max(l, 1e-5) * sin(w * 2.2) * exp(-w * w * 0.5) * (1.0 - age) * (1.0 - age) * low * seen;
    }
  #endif
    return g;
  }
  #ifdef RAIN_THING
  in vec3 vRwO, vRwN; flat in vec3 vRwD; uniform vec2 uSoak;
  /** beads in cells of s m: how far each leans the surface (xy), and how much there is of it here */
  vec3 rwBeads(vec2 q, float s, int seed, float W, float px) {
    // (each row pushed along by its own part, every other size's rows the other way, a third of the places bare, few of them large: in
    // plain cells, all alike, they were the weave of a cloth)
    bool turn = (seed & 1) == 0; vec2 a = (turn ? q.yx : q) / s; a.x += rwHash(ivec3(int(floor(a.y)), seed, 9)).x * 16.0;
    vec2 c = floor(a); vec3 h = rwHash(ivec3(ivec2(c), seed)), j = rwHash(ivec3(ivec2(c), seed + 31));
    if (j.z < 0.34) return vec3(0.0);
    float born = h.z * h.z * 60.0, r = s * 0.46 * (0.16 + 0.84 * j.x * j.x) * smoothstep(born, born + 8.0 + 60.0 * j.y, W);
    float fine = smoothstep(s * 0.5, s * 0.2, px);
    if (r <= 0.0 || fine <= 0.0) return vec3(0.0);
    vec2 d = (a - c - 0.5 - (h.xy - 0.5) * (1.0 - 2.0 * r / s) * 0.95) * s; if (turn) d = d.yx;
    d *= 1.0 + 0.12 * vec2(sin(d.y * 700.0 + h.x * 30.0), sin(d.x * 620.0 + h.y * 30.0));
    float x = length(d) / r;
    // (a drop on paint stands at some 70 degrees at its foot)
    return x >= 1.0 ? vec3(0.0) : vec3(d / r * (0.35 + 1.5 * x * x * x) * fine, smoothstep(1.0, 0.86, x) * fine);
  }
  #if RAIN_WET > 1
  /** water that has broken loose and runs down (q.y is down): its lean, how much there is of it, how clean the way behind it is */
  vec4 rwRun(vec2 q, float wide, float far_, int seed, float px, float W, float feed) {
    float lane = floor(q.x / wide); vec3 l = rwHash(ivec3(int(lane), seed, 5));
    float v = q.y + l.x * far_ * 7.0, cell = floor(v / far_), T = 3.5 + 7.0 * l.y, t = uRain.w / T + l.z * 19.0 + rwHash(ivec3(int(lane), int(cell), seed)).x, n = floor(t), f = t - n;
    vec3 h = rwHash(ivec3(int(lane) * 7 + int(n), int(cell), seed + 2));
    if (h.x > 0.12 + 0.34 * smoothstep(20.0, 160.0, W) * (0.35 + 0.65 * feed)) return vec4(0.0);
    // (it creeps, sticks, gathers what it meets and slips again)
    float go = f + 0.05 * sin(f * 21.0 + h.y * 6.0) + 0.025 * sin(f * 47.0 + h.z * 6.0), y = (v / far_ - cell) - clamp(go * 1.15, 0.0, 1.15);
    float x = (q.x / wide - lane - 0.5) * wide - wide * 0.16 * sin(v * 55.0 + h.y * 30.0) - wide * 0.08 * sin(v * 131.0), r = wide * (0.12 + 0.07 * h.z), fine = smoothstep(r * 2.0, r * 0.7, px);
    vec2 d = vec2(x, y * far_); d.y *= d.y < 0.0 ? 0.42 : 1.0;
    float k = length(d) / r; vec4 o = vec4(0.0);
    if (k < 1.0) o = vec4(d / r * (0.35 + 1.5 * k * k * k) * fine, smoothstep(1.0, 0.85, k) * fine, 1.0);
    // its way: a thin line of water that breaks into small beads
    float way = smoothstep(r * 0.95, r * 0.6, abs(x)) * step(y, 0.0) * smoothstep(-0.9, -0.05, y) * (1.0 - smoothstep(0.8, 1.0, f));
    // (the wet line it leaves stands proud in the middle: that is what the light picks out down a boat's side)
    if (k >= 1.0 && way > 0.0) o = vec4(x / r * 0.75 * fine * way, 0.0, 0.4 * fine * way, 1.0);
    // (here one and there none, no two the same: evenly spaced they were the stitches of a cloth)
    float u = v / 0.013 + h.x * 9.0, uc = floor(u); vec3 b = rwHash(ivec3(int(lane) * 131 + int(uc), int(n) & 63, seed + 9));
    float br = r * (0.14 + 0.5 * b.z * b.z); vec2 e = vec2(x - (b.x - 0.5) * r * 1.1, (u - uc - 0.25 - 0.5 * b.y) * 0.013); float m = length(e) / br;
    if (m < 1.0 && b.z > 0.45 && way > 0.0 && k >= 1.0) o = vec4(e / br * 0.9 * fine * way, way * fine * smoothstep(1.0, 0.7, m), 1.0);
    o.w = max(o.w, way);
    return o;
  }
  #endif
  #endif
`;
/** before the lighting: `normal`, `diffuseColor`, `roughnessFactor` as the surface has them dry */
const BODY = /* glsl */ `
  #ifdef RAIN_THING
  if (uRain.y > 0.0 || uSoak.x > 0.0) {
    float W = max(uRain.y, uSoak.x > 0.0 ? 150.0 * uSoak.x : 0.0);
    vec3 rwDx = dFdx(vViewPosition), rwDy = dFdy(vViewPosition), rwA = abs(vRwD), rwM = abs(vRwN), rwN = normalize(vRwN);
    float px = sqrt(length(rwDx) * length(rwDy)), up = -dot(rwN, normalize(vRwD));
    // the face it is on: down it (y) and across (x), by the thing's own axes; what lies flat has no down
    int g = rwA.y > max(rwA.x, rwA.z) ? 1 : rwA.x > rwA.z ? 0 : 2, m = rwM.y > max(rwM.x, rwM.z) ? 1 : rwM.x > rwM.z ? 0 : 2, a = m == g ? (g + 1) % 3 : 3 - g - m, b = m == g ? (g + 2) % 3 : g;
    vec2 q = vec2(vRwO[a], vRwO[b] * (m == g ? 1.0 : sign(vRwD[g])));
    float open_ = smoothstep(-0.35, 0.1, up), clings = smoothstep(-0.98, -0.6, up), steep = 1.0 - smoothstep(0.75, 0.95, up), lies = smoothstep(0.93, 0.985, up);
    vec3 dr = rwBeads(q, 0.0128, 11 + 2 * m, W * 1.4, px);
    if (dr.z <= 0.0) dr = rwBeads(q + 0.0037, 0.0081, 52 + 2 * m, W * 1.7, px);
    if (dr.z <= 0.0) dr = rwBeads(q + 0.0019, 0.0047, 91 + 2 * m, W * 2.0, px);
    // (what leans out over its own foot, a canoe's side, is out of the rain and has few beads; what runs off the rail above clings to it all the way down)
    dr *= max(open_, 0.3 * clings);
    float way = 0.0;
    #if RAIN_WET > 1
    if (steep > 0.0 && W > 14.0) { float feed = max(uRain.x, uSoak.x); vec4 r = rwRun(q, 0.026, 0.34, 71 + m, px, W, feed); if (r.z <= 0.0) { vec4 s = rwRun(q + 0.011, 0.017, 0.21, 81 + m, px, W, feed); r = vec4(s.xyz, max(r.w, s.w)); } way = r.w * steep * clings; r *= clings; if (r.z > 0.0 || r.w > 0.5) dr = mix(dr, r.xyz, steep); }
    #endif
    dr *= (1.0 - 0.85 * lies * smoothstep(60.0, 140.0, W));
    float film = max(way * 0.7, smoothstep(50.0, 170.0, W) * mix(0.35, 1.0, lies) * open_);
    vec2 rg = lies > 0.0 ? rwRings(q, px) * lies * smoothstep(40.0, 110.0, W) : vec2(0.0);
    // the thing's own two ways on the surface, as the eye has them
    vec2 u1 = dFdx(q), u2 = dFdy(q); float det = u1.x * u2.y - u1.y * u2.x;
    if (abs(det) > 1e-14) {
      vec3 T_ = normalize((-rwDx * u2.y + rwDy * u1.y) / det), B_ = normalize((rwDx * u2.x - rwDy * u1.x) / det), lean = T_ * (dr.x - rg.x) + B_ * (dr.y - rg.y);
      normal = normalize(normal + lean);
      #ifdef USE_CLEARCOAT
        clearcoatNormal = normalize(clearcoatNormal + lean);
      #endif
    }
    // what is soaked goes dark, paint and gloss hardly do; the drop itself gathers light at its foot and is dark at its shoulder
    float soaks = smoothstep(0.35, 0.85, roughnessFactor) * (1.0 - metalnessFactor);
    diffuseColor.rgb *= 1.0 - (0.42 * soaks * smoothstep(10.0, 90.0, W) + 0.06 * film) * max(open_, way);
    diffuseColor.rgb = diffuseColor.rgb * (1.0 + dr.z * (0.8 * clamp(dr.y, -1.0, 1.0) - 0.16)) + dr.z * smoothstep(0.35, 0.75, -dr.y) * smoothstep(0.75, 0.2, abs(dr.x)) * (0.05 + 0.22 * uRainAt.w);
    roughnessFactor = mix(roughnessFactor, 0.1, 0.8 * film);
    roughnessFactor = mix(roughnessFactor, 0.04, dr.z);
  }
  #else
  if (uRain.y > 0.0 && rwOwn < 1.0) {
    vec3 rwV = (vec4(-vViewPosition, 0.0) * viewMatrix).xyz, rwDx = dFdx(rwV), rwDy = dFdy(rwV), rwG = normalize(cross(rwDx, rwDy)); vec2 p = rwV.xz + uRainAt.xz;
    float px = sqrt(length(rwDx) * length(rwDy)), lies = rwLies(rwUp.y != 0.0 ? rwUp : rwG), up = clamp(dot(normal, normalize((viewMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), 0.0, 1.0);
    vec3 w = rwGround(p, px, lies, rwHigh(p)) * (1.0 - rwOwn);
    w.z *= 1.0 - rwRuns; rwRim *= 1.0 - rwRuns; rwDeep *= 1.0 - rwRuns;
    // (a wall takes a share of it, and nothing stands on it)
    w.xy *= mix(0.5, 1.0, up); w.y *= min(accraWetGloss, 1.3);
    // (how dark its depth and the soaked ground round it are is for the eye that stands over them: from the air every pool was a stain)
    float rwNear = 1.0 - smoothstep(0.004, 0.016, px);
    float lum = dot(diffuseColor.rgb, vec3(0.3, 0.59, 0.11));
    diffuseColor.rgb = max(mix(vec3(lum), diffuseColor.rgb, 1.0 + 0.22 * w.x), 0.0) * (1.0 - 0.45 * w.x * accraWetDark) * (1.0 - 0.08 * rwNear * rwRim * (1.0 - rwOwn));
    roughnessFactor = mix(roughnessFactor, 0.13, clamp(0.82 * w.y * mix(0.4, 1.0, up), 0.0, 0.95));
    // (a film fills the fine relief: with every ridge glinting through it, wet ground looked like a rough sea)
    if (rwUp.y != 0.0) normal = normalize(mix(normal, (viewMatrix * vec4(rwUp, 0.0)).xyz, 0.7 * min(w.y, 1.0)));
    if (w.z > 0.0) {
      vec2 rg = rwRings(p, px); rwPool = max(rwPool, w.z);
      normal = normalize(mix(normal, (viewMatrix * vec4(-0.4 * rg.x, 1.0, -0.4 * rg.y, 0.0)).xyz, w.z));
      // (a ring shows by what each side of it mirrors: the pale foot of the sky or its darker top)
      diffuseColor.rgb = diffuseColor.rgb * (1.0 - (0.03 + 0.13 * rwDeep) * rwNear * w.z) + mix(0.12, 0.26, smoothstep(0.15, 0.6, -rwV.y / length(rwV))) * w.z * clamp(dot(rg, normalize(rwV.xz + 1e-5)), -0.6, 1.0) * (0.4 + dot(diffuseColor.rgb, vec3(1.0))); roughnessFactor = mix(roughnessFactor, 0.035, w.z); accraSpec = mix(accraSpec, 1.0, w.z);
    }
  }
  #endif
`;

type Shader = { uniforms: Record<string, unknown>; vertexShader?: string; fragmentShader: string };
/** under the rain's cloud there is no blue sky and no sun to mirror (the environment is made once from the clear one, and wet concrete lay
 *  bright blue under a grey sky, 24 Dec 2026): the light from all round goes as grey as the haze and the sky the weather draws
 *  (`fogColor` is that grey), and standing water has the cloud's own dark and pale in it */
const GREY = /* glsl */ `
  #if defined(RE_IndirectDiffuse) && defined(RE_IndirectSpecular)
  if (uRainAt.w > 0.0) {
    // (nor the sun's own image in what is wet: from the air a whole beach shone white. The lamps come after this: lights/glsl.ts)
    reflectedLight.directSpecular *= 1.0 - uRainAt.w;
    #ifdef USE_CLEARCOAT
      clearcoatSpecularDirect *= 1.0 - uRainAt.w;
    #endif
    const vec3 rwL = vec3(0.2126, 0.7152, 0.0722), rwT = vec3(0.96, 1.0, 1.04);
    irradiance = mix(irradiance, dot(irradiance, rwL) * rwT, uRainAt.w); iblIrradiance = mix(iblIrradiance, dot(iblIrradiance, rwL) * rwT, uRainAt.w);
    #if defined(USE_FOG) && defined(USE_ENVMAP)
      vec3 rwR = (vec4(reflect(-geometryViewDir, geometryNormal), 0.0) * viewMatrix).xyz; float rwLit = mix(0.6, 0.92, smoothstep(-0.25, 0.05, rwR.y));
      if (rwPool > 0.0 && rwR.y > 0.02) {
        vec2 c = rwR.xz / (rwR.y + 0.12) * 1.6 + 40.0, i = floor(c), f = c - i; f *= f * (3.0 - 2.0 * f); ivec3 o = ivec3(ivec2(i), 7);
        float n = mix(mix(rwHash(o).x, rwHash(o + ivec3(1, 0, 0)).x, f.x), mix(rwHash(o + ivec3(0, 1, 0)).x, rwHash(o + ivec3(1, 1, 0)).x, f.x), f.y);
        rwLit *= mix(1.0, mix(0.84, 1.08, n), smoothstep(0.02, 0.3, rwR.y) * rwPool);
      }
      rwLit *= 1.0 + 0.45 * smoothstep(0.25, 0.95, rwR.y);      // (a covered sky is brightest overhead: what shows close to one's feet)
      radiance = mix(radiance, fogColor * rwLit * envMapIntensity, uRainAt.w);
      #ifdef USE_CLEARCOAT
        clearcoatRadiance = mix(clearcoatRadiance, fogColor * 0.9 * envMapIntensity, uRainAt.w);
      #endif
    #endif
  }
  #endif
`;
/** where water stands, for poolMirror.ts, in the picture's own alpha: the ground's mark (terrain.ts GROUND_MARK) and up to 0.07 over it, which
 *  the sea's pass and the glass's take for ground */
const MARK = /* glsl */ `
  #if RAIN_WET > 1 && defined(OPAQUE) && !defined(RAIN_THING)
  if (rwPool > 0.004 && gl_FragColor.a > 0.86) gl_FragColor.a = 0.9 + 0.07 * rwPool;
  #endif
`;
/** the ground's or a thing's rain put in a standard material's program (wetPatch does, where the level is over 0) */
export function rainPatch(sh: Shader): void {
  Object.assign(sh.uniforms, { uRain, uRainAt, uRainIs });
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>\nfloat accraWetGloss = 1.0, accraWetDark = 1.0, accraSpec = 1.0;\nuniform float uWet;\n${PARS.replace('@', String(level))}`)
    .replace('#include <lights_physical_fragment>', `${BODY}\n#include <lights_physical_fragment>\nmaterial.specularColor *= accraSpec; material.specularColorBlended *= accraSpec; material.specularF90 = min(material.specularF90 * accraSpec, 1.0);`)   // (soaked sand's is over 1, to shine for the eye that looks down on it: along the ground it gave back twice the sky it mirrors and lay there like snow, 25 Dec 2026)
    .replace('#include <lights_fragment_maps>', `#include <lights_fragment_maps>\n${GREY}`)
    .replace('#include <dithering_fragment>', `#include <dithering_fragment>\n${MARK}`);
}
/** a program that has rainPatch in it, made a thing's: beads in its own frame. `soak`: x how wet it came out of the sea (0..1), y how long since (s) */
export function rainThing(sh: Shader, soak: { value: THREE.Vector2 } = DRY): void {
  sh.uniforms.uSoak = soak;
  sh.fragmentShader = `#define RAIN_THING\n${sh.fragmentShader}`;
  sh.vertexShader = sh.vertexShader!.replace('#include <common>', '#include <common>\nout vec3 vRwO, vRwN; flat out vec3 vRwD;')
    .replace('#include <project_vertex>', `vRwO = position; vRwN = normal;
      #ifdef USE_INSTANCING
        vRwD = vec3(0.0, -1.0, 0.0) * mat3(modelMatrix) * mat3(instanceMatrix);
      #else
        vRwD = vec3(0.0, -1.0, 0.0) * mat3(modelMatrix);
      #endif
      #include <project_vertex>`);
}
const DRY = { value: new THREE.Vector2() };
/** a material's own copy for one thing that stands in the rain or comes out of the sea; its program is shared with the others of its kind.
 *  `patched`: it has the rain already (wetPatch); `soak`: the thing's own (rainThing) */
export function wetThing<M extends THREE.Material>(m: M, patched: boolean, soak: { value: THREE.Vector2 }): M {
  if (level === 0) return m;
  const c = m.clone() as M, own = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
  // (a standard material's copy starts from three's own defines and not from the one it is made from)
  c.defines = { ...m.defines };
  c.onBeforeCompile = (sh, r) => { own(sh, r); if (!patched) rainPatch(sh as unknown as Shader); rainThing(sh as unknown as Shader, soak); };
  c.customProgramCacheKey = () => `${key}|wet-thing${patched}`;
  return c;
}
