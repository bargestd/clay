// GLSL the ground's shaders share (Quality.groundDetail): the terrain (src/render/terrain.ts), the road surfaces and
// their decals (src/render/roadMaterial.ts). Compiled into a shader only under GROUND_DETAIL > 0.

/** The ground's look on the road surfaces (Quality.groundDetail, Kobina, 3 Dec 2026: "dirt grounds just look glossy,
 *  flat, almost one color ... concrete grounds show no texture or wear ... in real life some places have leaves and or a
 *  mix of sand and leaves at corners of roads"). Helpers: an integer hash (the map's metres reach thousands, where
 *  rhash's fract loses its digits), a height's slope on the map from how it changes over the screen, fallen leaves. */
export const GROUND_PARS = /* glsl */ `
  float gdh(ivec2 c, int salt){ uvec2 u = uvec2(c + ivec2(salt * 7919, salt * 104729)); uint h = (u.x * 1664525u) ^ (u.y * 22695477u + 2654435769u);
    h ^= h >> 15; h *= 2246822519u; h ^= h >> 13; h *= 3266489917u; h ^= h >> 16; return float(h) * (1.0 / 4294967296.0); }
  // value noise on the integer hash, for scales under a couple of metres (rnoise's hash loses its digits there)
  float gvn(vec2 p, int salt){ vec2 f = fract(p); ivec2 i = ivec2(floor(p)); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(gdh(i, salt), gdh(i + ivec2(1, 0), salt), u.x), mix(gdh(i + ivec2(0, 1), salt), gdh(i + ivec2(1, 1), salt), u.x), u.y); }
  // (rise per metre along the map's x and z, which is how the normal takes it: grain)
  vec2 mapGrad(float h, vec2 dPx, vec2 dPy){
    float det = dPx.x * dPy.y - dPx.y * dPy.x;
    vec2 dh = vec2(dFdx(h), dFdy(h));
    return abs(det) < 1e-14 ? vec2(0.0) : vec2(dPy.y * dh.x - dPx.y * dh.y, dPx.x * dh.y - dPy.x * dh.x) / det; }
  #if GROUND_DETAIL > 1
  // one cell 0.24 m across of a lattice of leaves: in some cells a leaf, 7 to 15 cm long, turned any way, broadest past
  // its middle, its vein darker, curled up at its edges; dried yellow-brown, brown, the odd red almond leaf, the odd green
  // (ao: the shade it throws on what it lies on, a centimetre round its edge, the most of it kept)
  float leafCell(vec2 p, float dens, float px, int salt, inout vec3 c, inout vec2 g, inout float ao){
    vec2 cq = p / 0.24; ivec2 ci = ivec2(floor(cq)); vec2 cf = (fract(cq) - 0.5) * 0.24;
    float h = gdh(ci, salt);
    if (h >= dens) return 0.0;
    float h1 = gdh(ci, salt + 1), h2 = gdh(ci, salt + 2), h3 = gdh(ci, salt + 3);
    float an = h1 * 6.2832, ca = cos(an), sa = sin(an);
    vec2 q = vec2(ca * cf.x + sa * cf.y, ca * cf.y - sa * cf.x) - (vec2(h2, h3) - 0.5) * 0.04;
    float L = mix(0.035, 0.075, h2), xl = clamp(q.x / L, -1.0, 1.0);
    float wl = L * mix(0.3, 0.48, h3) * (1.0 - xl * xl) * (1.0 + 0.3 * xl);
    float d = max(abs(q.y) - wl, abs(q.x) - L);
    float a = 1.0 - smoothstep(-0.5 * px, 0.5 * px + 0.002, d);
    ao = max(ao, 1.0 - smoothstep(0.0, 0.01 + px, d));
    if (a <= 0.0) return 0.0;
    float k = h / dens;
    vec3 col = k < 0.42 ? vec3(0.36, 0.25, 0.1) : k < 0.72 ? vec3(0.2, 0.12, 0.06) : k < 0.86 ? vec3(0.33, 0.11, 0.05) : k < 0.95 ? vec3(0.11, 0.08, 0.045) : vec3(0.16, 0.18, 0.07);
    col *= (0.78 + 0.44 * h3) * (1.0 - 0.3 * (1.0 - smoothstep(0.0, max(0.0025, px), abs(q.y))) * step(abs(q.x), 0.9 * L));
    float cu = clamp(q.y / max(wl, 1e-4), -1.0, 1.0) * (0.25 + 0.5 * h2);
    c = mix(c, col, a); g = mix(g, vec2(-sa, ca) * cu, a);
    return a; }
  // two lattices, the second half a cell over and drawn on top, so leaves lie across each other and no rows show
  float leafLitter(vec2 p, float dens, float px, inout vec3 c, inout vec2 g){
    float ao = 0.0, a = leafCell(p, dens, px, 11, c, g, ao);
    return max(a, leafCell(p + vec2(0.12, 0.07), dens, px, 23, c, g, ao)); }
  #endif`;

/** Weather on concrete that stands upright or hangs overhead (Quality.groundDetail; Kobina, 3 Dec 2026, a GTA 6
 *  bridge seen from below beside the game's: "lacks depth and weathering ... like the world is new"). The road shader's
 *  structures (decks' sides and soffits, piers, parapets, retaining walls: src/render/roadMaterial.ts) and the landmark
 *  models' concrete (src/render/heroMaterial.ts) both call it. `fu`: metres along the face and up it (under a deck: the
 *  map's metres); `px`: metres a pixel. Rain runs down a face: each run starts at a height of its own, is darkest under
 *  its start and fades over a metre or two below it, a hand to a forearm wide, soft at its sides; dark where dirt and
 *  algae follow the water, pale where the water washes the face clean, more of them on some stretches of a face than
 *  others. Black mould in blotches a metre across where the face stays damp; under a deck no runs, the damp in broad
 *  stains. Each part fades to its mean before it is finer than a pixel, so a face keeps its tone as it recedes.
 *  Returns x: dark runs, y: mould and damp, z: washed pale, w: the face's cloudy tone (0..1, 0.5 its mean).
 *  (The first try, 4 Dec 2026, was a noise stretched 1:25 up the face: even bars from top to bottom, a barcode. The
 *  second, runs alone with knife-cut tops: dashes on a face still as clean as the day it was cast.)
 *  The including shader gives CWB(p): a smooth noise 0..1, a cell a unit, and another four times as broad; CWN(p): the
 *  first alone; CWH(c): a hash 0..1 of a whole-numbered cell. Two or three fetches a pixel of weathered concrete, a
 *  few hashes for the runs within 30 cm a pixel, nothing on anything else. */
export const CONC_WEATHER_GLSL = /* glsl */ `
  float cwRun(vec2 fu, float w, float H, float dens, float salt){
    float cx = fu.x / w, ci = floor(cx);
    float h2 = CWH(vec2(ci, salt + 1.0));
    float cy = fu.y / (H * mix(0.6, 1.5, h2)) + h2 * 13.0, ri = floor(cy), t = cy - ri;
    float h1 = CWH(vec2(ci + ri * 57.0, salt));
    if (h1 > dens) return 0.0;
    float hw = mix(0.2, 0.5, CWH(vec2(ci + ri * 31.0, salt + 2.0)));
    float side = 1.0 - smoothstep(hw * 0.45, hw, abs(cx - ci - 0.5));
    return side * min(1.0, t * t * 1.35) * smoothstep(1.0, 0.82, t) * (0.55 + 0.45 * h1 / dens);
  }
  vec4 concWeather(vec2 fu, float px, bool under){
    vec2 bb = CWB(fu * 0.9 + vec2(3.7, 9.1));
    float far = 1.0 - smoothstep(0.3, 1.0, px);
    float mould = smoothstep(0.56, 0.8, bb.x * 0.5 + bb.y * 0.62);
    float cloud = mix(0.5, bb.x * 0.5 + bb.y * 0.5, far);
    if (under) {
      float sp = CWN(fu * 3.3 + vec2(1.3, 7.7));
      float stain = smoothstep(0.44, 0.72, bb.y * 0.7 + bb.x * 0.3 + (sp - 0.5) * 0.3);
      return vec4(0.0, mix(0.3, max(mould, stain * 0.75), far), 0.0, cloud);
    }
    float mid = 1.0 - smoothstep(0.1, 0.3, px), fine = 1.0 - smoothstep(0.025, 0.07, px);
    float run = 0.0, pale = 0.0;
    if (mid > 0.0) {
      float zone = smoothstep(0.3, 0.75, bb.y);            // (a stretch of the face that streaks, a stretch that hardly does)
      // grime in soft wisps down all of it (30 cm by 3 m), then the runs that stand out of it
      float wisp = CWN(vec2(fu.x * 3.1, fu.y * 0.33) + vec2(11.3, 2.9));
      run = max(smoothstep(0.45, 0.85, wisp) * (0.25 + 0.35 * zone), cwRun(fu, 0.42, 2.6, 0.15 + 0.45 * zone, 3.0));
      if (fine > 0.0) run = max(run, cwRun(fu, 0.09, 1.4, 0.05 + 0.2 * zone, 11.0) * fine * 0.85);
      pale = max(cwRun(fu + vec2(0.21, 0.0), 0.55, 2.3, 0.22, 23.0), smoothstep(0.4, 0.15, wisp) * 0.5) * (1.0 - run);
    }
    return vec4(mix(0.1, run, mid), mix(0.2, mould, far), mix(0.06, pale, mid), cloud);
  }`;
