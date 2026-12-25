// The rings rain makes on water that WebGL draws: the plain sea of Low and Medium (plainSurf.ts) and the lagoons and rivers the terrain paints
// (terrain.ts). x, y the slope, z how white; `px` a pixel's width there (m), `hard` how hard it rains, `now` the clock (s)
export const RAIN_RINGS_GLSL = /* glsl */ `
  // the rings rain makes: gpuocean/vendor/shaders/ocean.wgsl rainRings, with two sheets of its three
  vec3 dropHash(ivec3 a) { uvec3 v = uvec3(a) * 1664525u + 1013904223u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; v ^= v >> 16u; v.x += v.y * v.z; v.y += v.z * v.x; v.z += v.x * v.y; return vec3(v >> 8u) / 16777216.0; }
  vec3 rainRings(vec2 xz, float px, float hard, float now) {
    float near = 1.0 - smoothstep(0.045, 0.14, px), wave = max(0.05, 3.0 * px);
    vec3 g = vec3(0.0);
    if (near <= 0.0) return g;
    for (int k = 0; k < 2; k++) {
      float size = 0.33 + 0.18 * float(k);
      vec2 turn = k == 0 ? vec2(0.8, 0.6) : vec2(0.92388, 0.382683), p = vec2(xz.x * turn.x + xz.y * turn.y, xz.y * turn.x - xz.x * turn.y), q = p / size + float(k) * 17.3, c = floor(q);
      float t = now * 1.4 + dropHash(ivec3(ivec2(c), k)).x, age = fract(t);
      vec3 h = dropHash(ivec3(ivec2(c), int(t) * 3 + k + 7));
      if (h.z > 0.2 + 1.2 * hard) continue;
      vec2 d = (q - c - (0.32 + 0.36 * h.xy)) * size;
      float r = length(d), behind = (age * 0.36 * size + 0.01 - r) / wave, foot = max(0.0045 + 0.004 * h.y, 0.55 * px);
      float ring = sin(6.2832 * behind) * smoothstep(-0.5, 0.0, behind) * exp(-max(behind, 0.0) * 0.9) * (1.0 - age) * (1.0 - age) * (1.0 - smoothstep(0.22, 0.32, r / size));
      vec2 dir = d / max(r, 1e-3);
      g.xy += vec2(dir.x * turn.x - dir.y * turn.y, dir.x * turn.y + dir.y * turn.x) * ring * 1.5;
      if (h.x < 0.35 && age < 0.2) g.z = max(g.z, (1.0 - smoothstep(0.5, 1.1, min(r / foot, abs(r - 0.014 - 0.05 * age) / foot + 0.9 * step(-0.2, sin(atan(d.y, d.x) * 5.0 + 40.0 * h.y) + sin(atan(d.y, d.x) * 3.0 + 70.0 * h.x))))) * (1.0 - smoothstep(0.08, 0.2, age)) * clamp(0.008 / foot, 0.2, 1.0) * smoothstep(0.15, 0.5, hard));
    }
    return g * near;
  }
`;
