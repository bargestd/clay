// The cracks left on what stays of a wall or a jersey unit, drawn as thin strips over its face (the walls mesh,
// src/gen/walls.ts) that the facade shader shades from how far across the crack each pixel is (src/render/materials.ts
// CRACK_GLSL): the gap dark (deep in shadow, the wider the darker), its lips chipped where it is wide, a faint shadow
// beside it, and its coverage of a pixel worked out exactly, so a hairline far off greys the pixel a little instead of
// breaking into dashes. A strip runs a little wider than its crack (`reach`) so the lips and the shadow have room; the
// strip's own pixels are the wall's (same uv, same finish), so it does not show where the crack does not.

/** how far either side of a crack of half width `w` its strip reaches (m) */
export const reach = (w: number): number => 2.6 * w + 0.002;

/** the strips of `lines` ((u, v, half) triples, each a line), in face metres: per vertex its (u, v), which side it is
 *  (0 or 1), the crack's half width there; triangles by index */
export interface Strips { uv: Float32Array; side: Uint8Array; half: Float32Array; index: Uint32Array }

export function crackStrips(lines: Float32Array[], maxQuads = 1 << 20): Strips {
  let nv = 0, ni = 0;
  for (const l of lines) { const n = l.length / 3; if (n >= 2) { nv += 2 * n; ni += 6 * (n - 1); } }
  const uv = new Float32Array(nv * 2), side = new Uint8Array(nv), half = new Float32Array(nv), index = new Uint32Array(ni);
  let v = 0, i = 0, quads = 0;
  for (const l of lines) {
    const n = l.length / 3;
    if (n < 2 || quads + n - 1 > maxQuads) continue;
    for (let k = 0; k < n; k++) {
      // the mitre at a point: its two segments' normals averaged (a sharp turn not lengthened past twice)
      const a = Math.max(0, k - 1), b = Math.min(n - 1, k + 1);
      let tx = l[3 * b] - l[3 * a], ty = l[3 * b + 1] - l[3 * a + 1];
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl; ty /= tl;
      let m = 1;
      if (k > 0 && k < n - 1) {
        const ax = l[3 * k] - l[3 * a], ay = l[3 * k + 1] - l[3 * a + 1], al = Math.hypot(ax, ay) || 1;
        m = Math.min(2, 1 / Math.max(0.5, (ax * tx + ay * ty) / al));
      }
      const w = l[3 * k + 2], e = reach(w) * m;
      uv[2 * v] = l[3 * k] - ty * e; uv[2 * v + 1] = l[3 * k + 1] + tx * e; side[v] = 0; half[v] = w;
      uv[2 * v + 2] = l[3 * k] + ty * e; uv[2 * v + 3] = l[3 * k + 1] - tx * e; side[v + 1] = 1; half[v + 1] = w;
      if (k > 0) { index[i++] = v - 2; index[i++] = v - 1; index[i++] = v + 1; index[i++] = v - 2; index[i++] = v + 1; index[i++] = v; }
      v += 2;
    }
    quads += n - 1;
  }
  return { uv: uv.subarray(0, 2 * v), side: side.subarray(0, v), half: half.subarray(0, v), index: index.subarray(0, i) };
}

/** The crack's shading, GLSL: `alb` the wall's colour here, `a` the pixel's distance across the strip from its middle
 *  (m, signed), `w` the crack's half width, `px` a pixel's size on the wall (m), `uv` the wall's metres (for the
 *  chips). Needs vnoise(vec2). */
export const CRACK_GLSL = /* glsl */ `
  vec3 crackShade(vec3 alb, float a, float w, float px, vec2 uv) {
    float aa = abs(a);
    // chipped lips where it is wide: the edge broken back by a few millimetres in places
    float n = vnoise(uv * 380.0 + vec2(a * 50.0, 0.0)) * 0.6 + vnoise(uv * 1100.0) * 0.4;
    float wc = w * (1.0 + 1.1 * smoothstep(0.5, 0.85, n) * smoothstep(0.0003, 0.0012, w));
    // its share of the pixel: the gap [-wc, wc] over the pixel's width about it
    float cov = clamp((min(aa + px * 0.5, wc) - max(aa - px * 0.5, -wc)) / max(px, 1e-5), 0.0, 1.0);
    // the gap: in shadow, deeper the wider; the lips: a faint shadow and the dust caught there
    vec3 gap = alb * mix(0.32, 0.06, smoothstep(0.00015, 0.0016, w));
    float lip = (1.0 - smoothstep(wc, wc * 2.4 + 0.0012, aa)) * 0.22 * (1.0 - smoothstep(0.004, 0.02, px));
    return mix(alb * (1.0 - lip), gap, cov);
  }`;
