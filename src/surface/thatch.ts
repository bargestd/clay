// Thatch: straw from scans, laid in courses (Kobina, 22 Dec 2026: "the texture for the tatch roof is shit. get some PBR
// ones ... and add POM for realism"; "add this tatch to the roof types we have"). The finish 70 of the hand-built models
// (src/gen/landmark.ts FIN, drawn by src/render/heroMaterial.ts) and of the houses' thatch roofs
// (wasm/accra-gen/src/thatch.rs): the beach bars, La Palm's huts and any house given it in the editor share this shader.
//
// The scans are two layers of 1 m (pipeline/accra_pipeline/thatch.py, from Poly Haven's reed_roof_04 and riet_01, CC0):
// clean golden reed and old grey straw, each with its height, slopes, hollows and roughness. The roof's own shape gives
// the courses (blender/lib/thatch.py, thatch.rs): a texture coordinate is metres along the course and courses up the
// slope. Here each course is dealt into bundles of about 42 cm, and every bundle reads the scan at a place, a lean and a
// hand of its own. So no part of the tile stands beside itself again and no grid of it can form at any distance: that is
// what the anti-tiling sampler does for a ground (src/render/antiTile.ts, CLAUDE.md "No texture is ever seen
// repeating"), done with the straw's own seams, as paving does it with its blocks', and with one read in place of three.
//
// Cost: only where a face is thatch. Near (FADE.thatch): one read of each array, and on High and Ultra the march through
// the straw's depth within Quality.thatchFar (Quality.thatchRelief steps, of the height alone, mostly fewer). Beyond, no
// read at all: the straw's mean with its bundles, courses and weather.
import { TH_COURSE } from './thatchSize';

/** the layers' mean colours (linear) and what their hollows take off them (public/textures/thatch.json mean_linear; the
 *  occlusion's mean over the colour, measured on the same layers) */
export const TH_MEAN: [number, number, number][] = [[0.4948, 0.3761, 0.2309], [0.1493, 0.1319, 0.1129]];
const TH_HOLLOW = [0.839, 0.967];

const f3 = (v: number) => v.toFixed(4);

/** GLSL: thatchAt. Needs hh12 (heroMaterial.ts COMMON) and bfN (beach.ts); THATCH the march's steps (0: no depth),
 *  THATCH_TEX defined where the scans are read. */
export const THATCH_GLSL = /* glsl */ `
  #define TH_C ${f3(TH_COURSE)}
  #ifndef THATCH
  #define THATCH 0
  #endif
  #ifdef THATCH_TEX
  uniform sampler2DArray uThA;                  // colour (over its mean: the straw's own), height
  uniform sampler2DArray uThN;                  // slope along and up the straw, hollows, roughness
  #endif
  uniform float uThOn;                          // 1 once the scans are in
  struct ThOut { vec3 col; float ruf; vec3 tn; };
  float th1(float x, float s) {
    float i = floor(x), f = x - i;
    f = f * f * (3.0 - 2.0 * f);
    return mix(hh12(vec2(i, s)), hh12(vec2(i + 1.0, s)), f);
  }
  // uv: metres along the course, courses up the slope; gx, gy: its screen derivatives in metres; part: blender/lib/
  // thatch.py PARTS; V: to the eye, along the course, up the slope, out of it; wp: a place on the ground plan
  ThOut thatchAt(vec2 uv, vec2 gx, vec2 gy, float part, float wear, vec3 base, vec3 V, vec2 wp, float px, float near, float rel) {
    bool strip = part > 0.125 && part < 0.475, cut = part > 0.475 && part < 0.65, under = part > 0.65;
    float n = floor(uv.y), f = uv.y - n;
    float hang = part > 0.325 ? 2.0 * TH_C : TH_C;                   // (a strip at an eave is twice as long)
    float y = strip ? (f - 0.4) * hang : f * TH_C;
    // ---- its bundle: about 42 cm of the course, its sides where they fall
    float x = uv.x / 0.42 + hh12(vec2(n, 7.0)) * 9.0, i = floor(x), fr = x - i;
    float jl = 0.5 * (hh12(vec2(i, n)) - 0.5), jr = 0.5 * (hh12(vec2(i + 1.0, n)) - 0.5);
    if (fr < jl) { i -= 1.0; fr += 1.0; jr = jl; jl = 0.5 * (hh12(vec2(i, n)) - 0.5); }
    else if (fr > 1.0 + jr) { i += 1.0; fr -= 1.0; jl = jr; jr = 0.5 * (hh12(vec2(i + 1.0, n)) - 0.5); }
    float across = clamp((fr - jl) / (1.0 + jr - jl), 0.0, 1.0);
    vec2 id = vec2(i, n);
    float h1 = hh12(id + 3.1), h2 = hh12(id + 17.7), h3 = hh12(id + 41.3), h4 = hh12(id + 71.9);
    // ---- the weather, on the ground plan so it runs over every course: how grey the straw has gone, bleached and damp
    // patches. A soft range, never a line: close to, more and more of a bundle's straws are old ones (a pinch at a time);
    // and what a bundle or a course has of its own goes as it comes down to a few pixels, so from the air a roof is one
    // weathered surface with slow patches in it and no squares
    float kb = 1.0 - smoothstep(0.003, 0.014, px), kp = 1.0 - smoothstep(0.004, 0.014, px);
    float w1 = bfN(wp * 0.55), w2 = bfN(wp * 1.7 + 17.0), wm = 0.6 * w1 + 0.4 * w2;
    float grey = under ? 0.0 : smoothstep(0.12, 0.88, wear * 1.5 - 0.25 + (wm - 0.5) * 1.1 + (h4 - 0.5) * 0.25 * kb);
    float old = step(mix(0.5, 0.12 + 0.76 * mix(th1(uv.x / 0.045, n + 21.0), th1(uv.x / 0.012, n + 27.0), 0.5), kp), grey);
    vec3 tint = base * mix(vec3(1.08, 1.03, 0.93), vec3(0.91, 0.915, 0.80), mix(grey, old, 0.5 * kp)) * (1.0 + 0.10 * (h2 - 0.5) * kb)
      * (1.0 + 0.28 * (bfN(vec2(uv.x * 0.9 + n * 3.7, n * 0.61)) - 0.5) * (1.0 - smoothstep(0.010, 0.045, px))) * (0.84 + 0.32 * wm);
    tint = mix(tint, tint * vec3(0.60, 0.62, 0.56), smoothstep(0.54, 0.82, bfN(wp * 0.9 + 31.0)) * wear * 0.6);
    // ---- the courses: deep shade where one goes in under the butts of the next
    float mean = 0.80, line = 1.0, over = 0.0;
    // (the pinches of 6 cm and of a straw or two that a strip's ends are cut in)
    float kc = 1.0 - smoothstep(0.025, 0.08, px), kf = 1.0 - smoothstep(0.003, 0.012, px);
    if (!strip && !cut && !under) {
      #if THATCH > 0
      line = mix(1.0, 0.30, smoothstep(0.50, 0.92, f));
      #else
      // (the plain form, Low's and Medium's, has no strips of its own: the ragged ends of the course above are drawn over
      // this one's head, or its butts are a ruled line and the roof a stepped pyramid)
      float r1 = 0.40 * (0.22 + 0.78 * (0.40 * th1(uv.x / 0.25, n + 5.0) + 0.32 * mix(0.5, th1(uv.x / 0.060, n + 1.0), kc) + 0.28 * mix(0.5, th1(uv.x / 0.014, n + 10.0), kf)));
      float e = 1.0 - r1, soft = 0.012 + 0.6 * px / TH_C;
      over = smoothstep(e - soft, e + soft, f);
      line = mix(mix(1.0, 0.40, smoothstep(e - 0.34, e, f)), 0.86 + 0.26 * clamp((1.0 - f) / r1, 0.0, 1.0), over);
      #endif
      line = mix(line, mean, 0.65 * smoothstep(0.012, 0.045, px) + 0.35 * smoothstep(0.06, 0.25, px));
    }
    float crease = mix(under ? 0.88 : 0.76, 1.0, smoothstep(0.0, 0.07, min(across, 1.0 - across)));
    crease = mix(crease, 0.985, smoothstep(0.008, 0.030, px));
    ThOut o;
    o.ruf = 0.92;
    // (round a bundle; and over the butts, where a course is laid 9 degrees flatter than the roof and the strip hanging from
    // it as much steeper: both turn to the roof's own slope at the line between them, or a low sun draws it as a hard band)
    o.tn = vec3((across - 0.5) * 0.24 * kb, strip || cut || under ? 0.0 : mix(-0.14 * (1.0 - smoothstep(0.0, 0.7, f)), 0.1, over), 1.0);
    vec3 straw = vec3(mix(${f3(TH_HOLLOW[0])}, ${f3(TH_HOLLOW[1])}, grey));   // (the scan's own mean, its hollows in it)
    float tall = 0.6, deep = 0.0;                  // (how deep in the straw: its light has gone from straw to straw)
    #ifdef THATCH_TEX
    if (near > 0.0) {
      // the bundle's own place on the scan: leaning a little, one hand or the other
      float lean = (h1 - 0.5) * 0.24, hand = h3 < 0.5 ? -1.0 : 1.0, c = cos(lean), s = sin(lean);
      mat2 R = mat2(c, -s, s, c);
      vec2 q = R * vec2(fr * 0.42, y);
      vec2 at = vec2(q.x * hand, -q.y) + vec2(fract(h1 * 57.31), fract(h2 * 91.73));
      vec2 dx = R * gx, dy = R * gy;
      dx = vec2(dx.x * hand, -dx.y); dy = vec2(dy.x * hand, -dy.y);
      #if THATCH > 0
      if (rel > 0.0 && !strip && !cut) {           // (not in a strip: seen from below, along its straws, it only clots them)
        // through the straw's depth: down the line of sight until the scan's height is over it, then the crossing
        vec2 vq = R * V.xy;
        vec2 run = vec2(vq.x * hand, -vq.y) * (-0.032 * rel / max(V.z, 0.22));
        float lod = log2(max(max(length(dx), length(dy)) * 1024.0, 1.0));
        float st = 1.0 / float(THATCH), was = 0.0, hit = 1.0;
        for (int k = 0; k <= THATCH; k++) {
          float t = float(k) * st, h = textureLod(uThA, vec3(at + run * t, old), lod).a, d = h - (1.0 - t);
          if (d >= 0.0) { hit = k == 0 ? 0.0 : t - st * d / max(d - was, 1e-4); break; }
          was = d;
        }
        at += run * hit;
      }
      #endif
      vec4 a = textureGrad(uThA, vec3(at, old), dx, dy);
      #if THATCH_TEX > 512
      vec4 b = textureGrad(uThN, vec3(at, old), dx, dy);
      vec2 nq = (b.xy * 2.0 - 1.0) * vec2(hand, 1.0) * 1.25;
      nq = nq * R;                                 // (back out of the bundle's lean)
      o.tn.xy += nq * near;
      o.ruf = mix(o.ruf, b.w, near);
      float hollow = mix(1.0, b.z, 0.55 + 0.45 * rel);
      #else
      float hollow = 0.5 + 0.55 * a.a;
      #endif
      deep = 1.0 - hollow;
      hollow *= straw.x / (old > 0.5 ? ${f3(TH_HOLLOW[1])} : ${f3(TH_HOLLOW[0])});       // (either scan's hollows as dark on the whole as the mix)
      vec3 mn = old > 0.5 ? vec3(${TH_MEAN[1].map(f3).join(', ')}) : vec3(${TH_MEAN[0].map(f3).join(', ')});
      straw = mix(straw, a.rgb / mn * hollow, near);
      tall = mix(tall, a.a, near);
    }
    #endif
    if (strip) {
      // a strip's ends: cut a pinch of straws at a time, the straws that stand out reaching further
      float t = clamp(-y / (0.4 * hang), 0.0, 1.0);
      // (and hanks of 25 cm that keep the edge ragged from afar)
      float reach = 0.22 + 0.78 * (0.40 * th1(uv.x / 0.25, n + 4.0) + 0.32 * mix(0.5, th1(uv.x / 0.060, n), kc) + 0.28 * mix(0.5, th1(uv.x / 0.014, n + 9.0), kf));
      reach *= mix(0.95, 0.62 + 0.62 * tall, kf);
      if (t > reach) discard;
      line = 0.86 + 0.26 * t;                      // (the ends catch the light)
      // (an eave's hangs loose: the light comes through it, as warm as straw; a ridge's lies on the roof, thatch.py's 82)
      if (part > 0.325 && n < 81.0) tint *= mix(vec3(1.0), vec3(1.11, 0.985, 0.91), smoothstep(0.0, 0.3, t));
      o.tn.y += part > 0.325 ? -0.10 * t : mix(0.15, 0.06, t);    // (part of the roof, not a wall: only a little of its own hang)
    } else if (cut) {
      // the straw's cut ends, seen end on in their own shade; a course's are a thin line from afar, and between the ragged
      // ends over them black specks if they stayed as dark
      float kd = 1.0 - smoothstep(0.003, 0.012, px), ks = smoothstep(0.012, 0.07, px);
      straw *= mix(mix(0.6, 0.85, ks), 0.35 + 0.65 * hh12(floor(vec2(uv.x, y) / 0.008)), kd);
      line = mix(0.55, 0.8, ks);
    }
    // (deep in the straw and between its cut ends the light is straw's own: warmer the deeper, never the sky's blue on
    // yellow, which is olive; grey straw has little colour to lend it, and the roof's inside has its own in its colour)
    deep = cut ? 1.0 : under ? 0.0 : clamp(max(deep, 1.0 - line), 0.0, 1.0);
    o.col = tint * straw * line * crease * mix(vec3(1.0), vec3(1.12, 0.98, 0.93), deep * (1.0 - 0.6 * grey));
    return o;
  }
`;

/** GLSL for the normal step (heroMaterial.ts): the thatch's faces drawn, after every other finish's */
export const THATCH_BODY = /* glsl */ `
  {
    vec3 tP0 = dFdx(-vViewPosition), tP1 = dFdy(-vViewPosition);
    vec2 tU0 = dFdx(hFu) * vec2(1.0, TH_C), tU1 = dFdy(hFu) * vec2(1.0, TH_C);
    if (hFin > 69.5 && hFin < 70.5) {
      vec3 c1 = cross(tP1, normal), c0 = cross(normal, tP0);
      vec3 tT = c1 * tU0.x + c0 * tU1.x, tB = c1 * tU0.y + c0 * tU1.y;
      tT *= inversesqrt(max(dot(tT, tT), 1e-24));
      tB *= inversesqrt(max(dot(tB, tB), 1e-24));
      vec3 tV = normalize(vViewPosition);
      float tD = length(vViewPosition), tM = vn(vHazeW.xz * 0.09);
      ThOut th = thatchAt(hFu, tU0, tU1, vPbr.y, vPbr.w, srgb2lin(vCol.rgb), vec3(dot(tV, tT), dot(tV, tB), dot(tV, normal)),
        vHazeW.xz + vHazeW.y * vec2(0.6, 0.35), max(max(length(tU0), length(tU1)), 1e-5),
        fadeK(uFade[FADE_THATCH], tD, tM) * uThOn, fadeK(uFade[FADE_THATCH_RELIEF], tD, tM));
      // (a hand-built model's third byte is its lamps' light, not its shade: taken for shade it left a dark blot by day on the
      // roof over every lamp)
      #ifdef BEACH_FIN
      diffuseColor.rgb = th.col;
      #else
      diffuseColor.rgb = th.col * vPbr.z;
      #endif
      roughnessFactor = th.ruf;
      metalnessFactor = 0.0;
      accraSpec = 0.6; accraWetGloss = 0.3;                           // (straw soaks the rain up: dark, not a mirror)
      normal = normalize(tT * th.tn.x + tB * th.tn.y + normal * th.tn.z);
    }
  }`;
