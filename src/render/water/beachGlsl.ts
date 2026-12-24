// A beach's bed in GLSL: wasm/accra-sea bed.rs Bed::depth line for line, out to where the heightmap takes over (REACH), for
// the terrain's two shaders (src/render/terrain.ts, SEA_BED). `gBeach`: how much of the bar is here, and of the drawn bed;
// the vertex shader takes them from the map of places near the camera (uShoreMap, made in Rust with the waves': shore.rs)
// and hands them to the pixels.

/** the drawn ground reaches this far off the shore (m), going over into the heightmap's from the first (bed.rs NEAR, REACH) */
export const BEACH_NEAR = 47, BEACH_REACH = 58;

export const BEACH_GLSL = /* glsl */ `
  uniform vec4 uBeach[7];
  // how much of the bar, of the drawn bed; how far out its cusps push the step here (m)
  vec3 gBeach = vec3(1.0, 0.0, 0.0);
  vec3 shoreIs(vec4 m, vec2 p) { return vec3(max(m.r * 2.0 - 1.0, 0.0), m.a, uBeach[6].x * (0.5 + 0.5 * cos(dot(p, uBeach[6].zw) * uBeach[6].y))); }
  float beachBed(float s, int k) {
    vec4 A = uBeach[k], B = uBeach[k + 1], C = uBeach[k + 2];
    if (s <= A.y) return s * 0.06;
    if (s < A.z) return A.x + (s - A.y) * (A.w - A.x) / (A.z - A.y);
    float o = C.x + (C.y - C.x) * smoothstep(B.y + B.w, 115.0, s);
    float d = A.w + (B.x - A.w) * smoothstep(C.w, C.z, s) + (o - B.x) * smoothstep(C.z, B.y + B.w, s);
    float x = (s - B.y) / B.w;
    if (abs(x) >= 1.0) return d;
    float hump = (1.0 - x * x) * (1.0 - x * x);
    return d + hump * ((B.z - (B.x + (C.x - B.x) * 0.5)) * gBeach.x + 0.3 * (1.0 - gBeach.x));
  }
  /** metres under mean tide, s m off the shore */
  float beachDepth(float s) {
    float d = beachBed(s, 0);
    return gBeach.y > 0.01 ? mix(d, beachBed(s - gBeach.z * smoothstep(1.0, 6.0, s) * (1.0 - smoothstep(12.0, 22.0, s)), 3), gBeach.y) : d;
  }`;

/** the vertex shader's: the map of places round the camera (x, y: its north-west corner, z: 1 / its side, w: there is one) */
export const SHORE_MAP_GLSL = /* glsl */ `
  uniform sampler2D uShoreMap;
  uniform vec4 uShoreWin;
  void shoreAt(vec2 p) {
    if (uShoreWin.w < 0.5) return;
    vec2 uv = vec2(p.x - uShoreWin.x, uShoreWin.y - p.y) * uShoreWin.z;
    float e = min(min(uv.x, uv.y), min(1.0 - uv.x, 1.0 - uv.y));
    if (e <= 0.004) return;
    gBeach = mix(gBeach, shoreIs(textureLod(uShoreMap, uv, 0.0), p), smoothstep(0.004, 0.06, e));
  }`;
