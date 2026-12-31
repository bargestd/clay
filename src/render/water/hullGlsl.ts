// The boats the plain sea of Low and Medium is kept out of (Quality.hulls): ../gpuocean/hull.wgsl's sums, the block in a small
// float texture, a hull a row (its header left out).
import * as THREE from 'three';

export interface HullUniforms { uHulls: { value: THREE.DataTexture }; uHullN: { value: number } }
/** none near, and room for them only once there are (floats.ts) */
export const hullUniforms = (): HullUniforms => ({ uHulls: { value: new THREE.DataTexture(new Float32Array(4), 1, 1, THREE.RGBAFormat, THREE.FloatType) }, uHullN: { value: 0 } });

export const HULL_GLSL = /* glsl */ `
  uniform highp sampler2D uHulls;
  uniform float uHullN;
  vec4 hullAt(int k, int i) { return texelFetch(uHulls, ivec2(i, k), 0); }
  float hullWide(int k, float y, vec3 s) {
    float rail = hullAt(k, 2).z, u = y / max(rail, 0.01) - 1.0, t = (y - s.y) / max(s.z - s.y, 0.01);
    return rail > 0.0 ? (y > rail ? max(0.86 - 0.17 * u * u, 0.0) : sqrt(clamp((y - s.y) / max(rail - s.y, 0.01), 0.0, 1.0))) : sqrt(max(t * (2.0 - t), 0.0));
  }
  bool inHull(vec3 p) {
    for (int k = 0; k < 64; k++) {
      if (float(k) >= uHullN) break;
      // (four numbers a texel: place and turn 0 to 6, length 7, circle 8, then from 12 on three a station)
      vec4 a = hullAt(k, 0), b = hullAt(k, 1);
      vec3 d = p - a.xyz;
      float r = hullAt(k, 2).x;
      if (dot(d.xz, d.xz) > r * r) continue;
      vec3 q = -vec3(a.w, b.xy), t = 2.0 * cross(q, d), l = d + b.z * t + cross(q, t);
      float x = (l.x / b.w + 0.5) * 15.0;
      if (x < 0.0 || x > 15.0) continue;
      int i = min(int(x), 14), at = 12 + i * 3;
      float s[6];
      for (int j = 0; j < 6; j++) s[j] = hullAt(k, (at + j) >> 2)[(at + j) & 3];
      float f = x - float(i), half0 = mix(s[0], s[3], f), floor0 = mix(s[1], s[4], f), side0 = mix(s[2], s[5], f);
      if (l.y < floor0 || l.y > side0) continue;
      if (abs(l.z) < half0 * hullWide(k, l.y, vec3(half0, floor0, side0))) return true;
    }
    return false;
  }`;
