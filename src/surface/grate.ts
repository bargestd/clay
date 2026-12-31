// A cast drain grating seen in depth on a flat face (Kobina, 30 Dec 2026, on the drain round the mall's jets: "make this type of rain drain cover, flat sheet but with depth
// perception using the same techniques we used for the road drains and the gulleys"): the road gully's way (src/render/roadMaterial.ts gullyGrate), for a long run. Two
// rails with round-topped bars between them, half a metre to a piece, over a channel. Each pixel follows the eye's ray: on to a bar's round top or its side, a rail's
// side, or past them into the channel. So the gaps close up towards a low view, as a real one's do. Where a bar is under about a pixel: the average from that angle.
// Cost: about 70 ALU a pixel of a grating, no picture, no read.

/** its width (m); its bars' pitch */
export const GRATE = { wide: 0.15, pitch: 0.03 };
const n = (v: number): string => v.toFixed(5);

/** `GT_N(p)` a noise 0..1 is to be defined before this. x along it, y across it from its edge (m); r the ray from the eye (along, across, up); w a pixel along it (m); end: how far
 *  (m) the piece's end is. Gives how much of the iron's colour is seen, 0 for the channel, whose own is `under`; the way it faces (along, across, up) */
export const GRATE_GLSL = /* glsl */ `
struct GtOut { float iron; float under; vec3 n; };
GtOut grateAt(float x, float y, vec3 r, float w, float end) {
  const float W = ${n(GRATE.wide)}, P = ${n(GRATE.pitch)}, RL = 0.0150, BR = 0.0072, HB = 0.0240, DP = 0.1500;
  GtOut o; o.iron = 1.0; o.under = 0.0; o.n = vec3(0.0, 0.0, 1.0); r.z = min(r.z, -0.03);
  float piece = 0.25 - abs(fract(x / 0.5) - 0.5) * 0.5, side = min(y, W - y);
  // (the joint between two pieces, the crack beside the rails)
  if (side > RL && end > 0.010 && piece > 0.0075) {
    float c = (floor(x / P) + 0.5) * P, t = 1e4, way = r.x < 0.0 ? -1.0 : 1.0, a = dot(r.xz, r.xz); vec2 m = vec2(0.0);
    for (int i = 0; i < 2; i++) {
      float cx = c + way * P * float(i); vec2 q = vec2(x - cx, BR); float b = dot(q, r.xz), d = b * b - a * (dot(q, q) - BR * BR);
      if (d > 0.0) { float k = (-b - sqrt(d)) / a; vec2 h = q + r.xz * k; if (k > -1e-4 && k < t && h.y > 0.0) { t = k; m = h / BR; } }
      float s = (cx - way * BR - x) / (abs(r.x) > 1e-4 ? r.x : way * 1e-4), z = r.z * s; if (s > 0.0 && s < t && z <= -BR && z > -HB) { t = s; m = vec2(-way, 0.0); }
    }
    float ty = (r.y > 0.0 ? W - RL - y : RL - y) / (abs(r.y) > 1e-4 ? r.y : (r.y > 0.0 ? 1e-4 : -1e-4)), d = -r.z * min(t, ty);
    if (d < HB) { o.n = ty < t ? vec3(0.0, -sign(r.y), 0.0) : vec3(m.x, 0.0, max(m.y, 0.0)); o.iron = mix(1.0, 0.22, d / HB); }
    else { float tf = DP / -r.z; o.iron = 0.0; o.under = (ty < tf ? 1.0 : 0.55) * mix(0.42, 0.06, smoothstep(HB, DP, -r.z * min(ty, tf))); }
    // (far off: its average from this angle)
    float far = smoothstep(0.3 * P, 0.9 * P, w);
    if (far > 0.0) { float f = clamp((2.0 * BR + (HB - BR) * abs(r.x / r.z)) / P, 0.0, 1.0); o.iron = mix(o.iron, f * 0.66, far); o.under = mix(o.under, 0.12 * (1.0 - f), far); o.n = normalize(mix(o.n, vec3(0.0, 0.0, 1.0), far)); }
  } else {
    // a rail: its lip turned down at both edges; the hairline between two pieces
    float e = 0.0022, l = clamp((e - side) / e, 0.0, 1.0) - clamp((side - RL + e) / e, 0.0, 1.0) * step(side, RL), up = 1.0 - smoothstep(0.0008, 0.0030, w);
    o.n = normalize(vec3(0.0, (y < 0.5 * W ? -1.0 : 1.0) * l * 0.9 * up, 1.0)); o.iron = 1.0 - 0.75 * clamp((0.0011 + 0.5 * w - min(piece, end)) / w, 0.0, 1.0) * min(1.0, 0.0022 / w);
  }
  return o;
}
`;
