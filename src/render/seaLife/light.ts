// The light under the water, as the sea life's materials and the terrain's bed have it: the caustic web, how much is left at a depth, and a
// pixel's place in a dithered fade.
/** the net of light the waves throw on what is under them, at p (m) and the clock t (s): 0 in its meshes, 1 and a little more where its lines meet, 0.19 on
 *  the whole. The far corners of cells that wander, twice, the second finer and turned, both bent: a mesh a hand to a pace wide, and none like the
 *  next. (The lines where two noises crossed, as it was, lay on Low and Medium's bed as a map's contours, 25 Dec 2026.) The terrain's bed has the same */
export const SEA_NET_GLSL = `
  vec2 netHash(vec2 p){ vec3 q = fract(p.xyx * vec3(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
  float netCells(vec2 p, float t){
    vec2 i = floor(p), f = p - i;
    float m = 9.0;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      vec2 g = vec2(float(x), float(y)), d = g + 0.5 + 0.42 * sin(t + 6.2832 * netHash(i + g)) - f;
      m = min(m, dot(d, d));
    }
    return m;
  }
  float seaNet(vec2 p, float t){
    p += 0.12 * sin(p.yx * vec2(2.3, 2.1) + t * vec2(0.7, -0.6)) + 0.06 * sin(p.yx * vec2(5.1, 4.7) + t * vec2(-1.0, 1.1));
    float a = min(netCells(p * 1.5, t * 1.1) * 1.35, 1.0), b = min(netCells(mat2(0.6216, 0.7833, -0.7833, 0.6216) * p * 2.1 + vec2(3.7, 1.3), 2.0 - t * 1.3) * 1.35, 1.0);
    // (to the fourth: thin bright lines round dim cells, as light through waves is. Squared, it was a faint blur, 25 Dec 2026)
    a *= a; b *= b;
    return 1.9 * a * a + 1.1 * b * b;
  }`;
/** the net on a thing that lives in the sea, and the noise its materials paint with */
export const CAUSTIC_GLSL = `
  uniform vec2 uCaust;
  uniform float uWaterY;
  float slHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float slNoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(slHash(i), slHash(i + vec2(1,0)), u.x), mix(slHash(i + vec2(0,1)), slHash(i + vec2(1,1)), u.x), u.y); }
  ${SEA_NET_GLSL}
  float slCaustic(vec3 wp, vec3 n){
    // (a fish in the air, in its leap, has none on it)
    if (wp.y > uWaterY + 0.05) return 1.0;
    // (too little of it to change a colour: it is not worked out)
    float k = uCaust.x * 2.5 * exp(-max(0.0, -wp.y) * 0.12) * clamp(n.y * 0.7 + 0.3, 0.0, 1.0);
    if (k < 0.001) return 1.0;
    return 1.0 + k * seaNet(vec2(wp.x, -wp.z), uCaust.y);
  }
  // a pixel's place in a dithered fade (interleaved gradient noise)
  float slDither(){ return fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))); }
  // the light left at a depth under the surface (uWaterY): darker and less red the deeper, as the terrain's bed goes from
  // wet sand to dark silt (terrain.ts), so what lives on it is not lit brighter than it
  // (with step 2's bed, uBedLook, the water over a thing takes its light, over the bed as over what stands on it: the composite's
  // fromIn, gpuocean/composite.ts. Darkened here as well, every rock was a black shape, 23 Dec 2026)
  uniform float uBedLook;
  vec3 slDeep(vec3 wp){ if (uBedLook > 0.5) return vec3(1.0);
    float d = max(0.0, uWaterY - wp.y);
    return mix(1.0, 0.45, smoothstep(1.0, 14.0, d)) * mix(1.0, 0.8, smoothstep(10.0, 45.0, d)) * vec3(max(0.5, exp(-0.035 * d)), max(0.75, exp(-0.01 * d)), 1.0); }`;
