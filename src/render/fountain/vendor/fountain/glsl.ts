// GLSL shared by the fountain's draws. Everything that moves is a closed-form function of the clock: a parcel of
// water launched at time tL with the pump's speed at tL flies under gravity and linear air drag, so a column, a sheet,
// a drop or a puff of mist is placed by its vertex shader from (nozzle, seed, time) and nothing is simulated on the CPU.
// The pump's speed over time is a texture (program.ts), so a change of pressure travels up a jet as it does in water:
// the parcels already in the air keep the speed they left with.

/** texels a nozzle takes in the nozzle table (system.ts writes them) */
export const NOZ_TEXELS = 17;

export const COMMON = /* glsl */ `
  uniform sampler2D uNoz;
  uniform sampler2D uProg;
  uniform float uProgRows;
  uniform float uTime;
  uniform vec2 uWind;
  uniform vec3 uSunDir;
  uniform vec3 uSunCol;
  uniform vec3 uSkyCol;
  uniform vec3 uGroundCol;
  uniform float uNight;
  uniform float uRainbow;

  const float G = 9.81;
  const float PI = 3.14159265;

  vec4 noz(int i, int k) { return texelFetch(uNoz, ivec2(k, i), 0); }

  // the program at time t: x pump speed (0..1), y light (0..1), z hue, w how much the hue replaces the nozzle's colour
  vec4 prog(float row, float len, float t) { return texture(uProg, vec2(fract(t / len) + 0.5 / 1920.0, (row + 0.5) / uProgRows)); }

  // a parcel launched from p0 at v0, after a seconds, under gravity and linear drag at rate k (1/s) towards the
  // terminal velocity vt (gravity's g/k down, and the wind across)
  vec3 dragPos(vec3 p0, vec3 v0, vec3 vt, float k, float a) { return p0 + vt * a + (v0 - vt) * ((1.0 - exp(-k * a)) / k); }
  vec3 dragVel(vec3 v0, vec3 vt, float k, float a) { return vt + (v0 - vt) * exp(-k * a); }
  vec3 termVel(float k, float windShare) { return vec3(uWind.x * windShare, -G / k, uWind.y * windShare); }
  // seconds to the top for an upward speed vy
  float apexTime(float vy, float k) { return log(1.0 + k * max(vy, 0.0) / G) / k; }

  // where water at xz comes down: the plaza, the pool, or a bowl (texels 5 to 8 of the nozzle)
  float landY(vec2 xz, vec4 t5, vec4 t6, vec4 t7, vec4 t8) {
    vec2 d = xz - t5.xy;
    // ACCRA: a long pool turned (system.ts writes 1 + its yaw in t5.z): the test in its own frame
    if (t5.z > 1.0005) { float th = t5.z - 1.001, c = cos(th), s = sin(th); d = vec2(d.x * c - d.y * s, d.x * s + d.y * c); }
    float r = length(d);
    bool pool = t5.z < 0.5 ? r < t6.x : (abs(d.x) < t6.x && abs(d.y) < t6.y);
    float y = pool ? t5.w : t6.z;
    if (r < t7.x) y = max(y, t8.x);
    if (r < t7.y) y = max(y, t8.y);
    if (r < t7.z) y = max(y, t8.z);
    return y;
  }

  // a well-mixed hash (pcg4d): four numbers in 0..1 from two integers
  uvec4 pcg4d(uvec4 v) {
    v = v * 1664525u + 1013904223u;
    v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
    v ^= v >> 16u;
    v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
    return v;
  }
  vec4 rand4(uint a, uint b) { return vec4(pcg4d(uvec4(a, b, a ^ 0x9e3779b9u, b + 0x7f4a7c15u))) * (1.0 / 4294967296.0); }

  // a direction in a cone about +y, from two numbers
  vec3 sphereDir(vec2 r) {
    float z = r.x * 2.0 - 1.0, a = r.y * 2.0 * PI, s = sqrt(1.0 - z * z);
    return vec3(s * cos(a), z, s * sin(a));
  }

  // Henyey-Greenstein, normalised so that scattering the same every way is 1
  float hgN(float c, float g) { float g2 = g * g; return (1.0 - g2) / pow(1.0 + g2 - 2.0 * g * c, 1.5); }

  // the rainbow: c is the cosine of the scattering angle (1 straight on from the sun). The primary bow is 40.6 to
  // 42.3 degrees from the antisolar point, red outside, sharp on its outer edge; the secondary 50.4 to 53, reversed and
  // fainter; inside the primary the drops are brighter, between the two darker (Alexander's band)
  vec3 rainbow(float c) {
    float a = degrees(acos(clamp(-c, -1.0, 1.0)));
    vec3 c1 = vec3(42.3, 41.6, 40.7), c2 = vec3(50.4, 51.3, 53.0);
    vec3 d1 = a - c1, d2 = a - c2;
    vec3 w1 = mix(vec3(1.3), vec3(0.45), step(0.0, d1));
    vec3 p = exp(-d1 * d1 / (w1 * w1)) + 0.42 * exp(-d2 * d2 / 1.1);
    float inside = 0.18 * (1.0 - smoothstep(30.0, 40.5, a)) * smoothstep(10.0, 30.0, a);
    return p + inside;
  }

  // where a sheet's parcel at u (0..1 round a ring, or along a straight lip) leaves, the way it goes before the pump's
  // speed, the direction across the flow, and how much more or less water it carries there. A weir's lip faces the
  // way of t1.xz with half its length in t2.z; a rock lip (t11.x) juts, dips and carries water unevenly
  void sheetStart(int i, vec4 t0, vec4 t1, vec4 t2, vec4 t8, vec4 t11, float u, out vec3 p0, out vec3 dir, out vec3 across, out float lip) {
    float el = t8.w;
    if (t0.w > 4.5) {
      vec3 face = normalize(vec3(t1.x, 0.0, t1.z) + 1e-5);
      across = vec3(-face.z, 0.0, face.x);
      float x = (u * 2.0 - 1.0) * t2.z;
      // (the lip's rock: features over a metre or more, many sheet columns each. Finer than a column, or a speed
      // that changes much from one to the next, and neighbouring columns land metres apart: the sheet folds like an
      // accordion and its folds draw as wedges. Its raggedness at a finer scale is the fragment shader's)
      float q = u * t2.z * 0.8;
      vec4 n = mix(rand4(uint(i) + 77u, uint(floor(q))), rand4(uint(i) + 77u, uint(floor(q)) + 1u), smoothstep(0.0, 1.0, fract(q)));
      vec4 m = mix(rand4(uint(i) + 91u, uint(floor(q * 2.3))), rand4(uint(i) + 91u, uint(floor(q * 2.3)) + 1u), smoothstep(0.0, 1.0, fract(q * 2.3)));
      float rough = t11.x;
      // (a lip that is not straight: out along the face by its own curve, and the sheet's width runs along that)
      float xn = u * 2.0 - 1.0;
      vec4 t12 = noz(i, 12);
      p0 = t0.xyz + across * x + face * (t12.x * xn + t12.y * xn * xn + rough * 0.15 * (n.x - 0.5)) - vec3(0.0, rough * 0.12 * n.y, 0.0);
      across = normalize(across + face * (t12.x + 2.0 * t12.y * xn) / max(t2.z, 0.05));
      dir = face * cos(el) + vec3(0.0, sin(el), 0.0);
      lip = 1.0 + 0.03 * (m.z - 0.5) + rough * (0.1 * (n.z - 0.5) + 0.03 * (m.x - 0.5));
    } else {
      float ang = u * 2.0 * PI;
      vec3 rad = vec3(cos(ang), 0.0, sin(ang));
      across = vec3(-sin(ang), 0.0, cos(ang));
      p0 = t0.xyz + rad * t2.z;
      dir = rad * cos(el) + vec3(0.0, sin(el), 0.0);
      // (a bowl's rim is never quite level: the flow over it varies a little round it)
      // (smooth round it, a feature over several columns: a jump from one to the next folds the sheet)
      float q = u * 16.0;
      float r = mix(rand4(uint(i), uint(floor(q))).x, rand4(uint(i), uint(floor(q)) + 1u).x, smoothstep(0.0, 1.0, fract(q)));
      if (q > 15.0) r = mix(rand4(uint(i), 15u).x, rand4(uint(i), 0u).x, smoothstep(0.0, 1.0, q - 15.0));
      lip = 1.0 + 0.12 * (r - 0.5) * step(3.5, t0.w);
    }
  }

  // how far out along its face a weir's lip lies at x (-1 its left end, 1 its right): its lip's curve (texel 12)
  float lipOut(int i, float x) { vec4 t12 = noz(i, 12); return t12.x * x + t12.y * x * x; }

  vec3 hue3(float h) { return clamp(abs(fract(h + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); }

  // the uplight on a parcel from its nozzle's lamp at night (the program's light and hue), fading with height
  vec3 upLight(vec4 t3, vec4 pr, float above, float reach) {
    vec3 col = mix(t3.rgb, hue3(pr.z), pr.w);
    return col * t3.w * pr.y * uNight * exp(-max(above, 0.0) / max(reach, 0.5));
  }
`;

/** the full-screen pass vertex shader (a triangle that covers the screen) */
export const FULL_VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = position.xy * 0.5 + 0.5; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
