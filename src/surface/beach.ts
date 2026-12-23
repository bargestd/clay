// The beach bars' surfaces (Labadi and Laboma built by hand, 22 Dec 2026): bamboo and corrugated zinc on the
// hand-built landmarks (src/render/heroMaterial.ts, the finishes 68 and 69 of src/gen/landmark.ts FIN; thatch, 70, is
// src/surface/thatch.ts). Each is worked
// out from the thing's real sizes in metres on the face's own coordinates (u level along the face, v up it), from
// hashes fixed to the world: no tile, so nothing in them can repeat (CLAUDE.md, "No texture is ever seen repeating");
// the one scan read is the props kit's rust, through the anti-tiling sampler. Every band of detail fades to its own mean
// as a pixel grows past it, so from the air a roof is a plain colour with its patches of wear.
//
// Cost: arithmetic, and up to three reads of the rust where a sheet has rusted; nothing on any other finish but the test
// of its number. Landmarks only (BEACH_FIN: the double-sided program).

/** GLSL: beachFin: `fin` 68 zinc, 69 bamboo; `u` the face's coordinates (m) with their screen derivatives,
 *  `px` metres a pixel, `wear` the material's _w; changes `base` (linear colour) and gives `k` its shade, `sl` the tilt
 *  of the surface along u and v, `ruf` what it adds to the roughness, `met` its share of the metalness. Needs hh12
 *  (heroMaterial.ts COMMON), the varying vHazeW, ANTI_TILE_GLSL and the kit's array uKitA. */
export const BEACH_GLSL = /* glsl */ `
  // value noise on hashes, one cell a unit: it has no period (vn's texture comes round every 4 units)
  float bfN(vec2 p) {
    vec2 i = floor(p), f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(hh12(i), hh12(i + vec2(1.0, 0.0)), f.x), mix(hh12(i + vec2(0.0, 1.0)), hh12(i + 1.0), f.x), f.y);
  }
  void beachFin(float fin, vec2 u, vec2 dx, vec2 dy, float px, float wear, inout vec3 base, inout float k, inout vec2 sl, inout float ruf, inout float met) {
    if (fin < 68.5) {
      // corrugated zinc: waves of 76 mm, sheets 0.76 m by about 2.4 m lapped over their neighbours, each sheet's own age
      float col = floor(u.x / 0.76);
      float rowV = u.y / 2.4 + 0.35 * hh12(vec2(col, 11.0)), row = floor(rowV);
      float sh = hh12(vec2(col, row) + 3.0), sh2 = hh12(vec2(row, col) + 19.0);
      float kp = 1.0 - smoothstep(0.014, 0.03, px), kl = 1.0 - smoothstep(0.03, 0.12, px);   // (gone at 2.5 pixels a wave: past that they beat against the screen's rows)
      float a = u.x * 82.673;
      sl.x = 0.62 * sin(a) * kp;
      k = (0.9 + 0.1 * cos(a) * kp) * (0.86 + 0.26 * sh);
      // the laps: a sheet's lower edge over the next, its shadow under it; its side over the neighbour's
      float ly = (rowV - row) * 2.4, lx = u.x - col * 0.76;
      k *= 1.0 - kl * (0.38 * (1.0 - smoothstep(0.0, max(0.022, px), 2.4 - ly)) + 0.22 * (1.0 - smoothstep(0.0, max(0.012, px), lx)));
      // rust: patches, more of it on some sheets than others, creeping down from the laps and out from the nails
      float n = 0.6 * bfN(u * vec2(1.7, 0.75)) + 0.4 * bfN(u * vec2(7.3, 2.1) + 31.0);
      float lap = exp(-(2.4 - ly) * 5.0) * 0.22 + exp(-ly * 7.0) * 0.14;
      float ru = smoothstep(0.0, 0.32, n + lap + 0.5 * (sh2 - 0.5) + 0.95 * wear - 1.05);
      float nl = length(vec2(fract(u.x / 0.228) - 0.5, fract(ly / 0.6) - 0.5) * vec2(0.228, 0.6));
      ru = max(ru, (1.0 - smoothstep(0.012, 0.03, nl)) * kp * step(0.12, wear) * 0.8);
      if (ru > 0.004) {
        AtS ra = atAt(atHex(u / 0.9), u / 1.5, vec2(0.0), true);
        vec3 rc;
        AT_ALB(rc, ra, uKitA, 4.0, dx / 1.5, dy / 1.5);
        rc = mix(rc, rc * vec3(0.82, 0.42, 0.2), 0.75) * (0.7 + 0.5 * bfN(u * 3.1 + 7.0));
        base = mix(base, rc, ru);
      }
      ruf = 0.4 * ru + 0.12 * (1.0 - kp) + 0.1 * (sh - 0.5);
      met = 1.0 - ru;
    } else {
      // bamboo: canes of 48 mm side by side, a node every 25 to 40 cm at its own height on each, its own shade of straw
      float c = u.x / 0.048, id = floor(c), x = (c - id) * 2.0 - 1.0;
      float h = hh12(vec2(id, 5.0)), h2 = hh12(vec2(id, 23.0));
      float kc = 1.0 - smoothstep(0.012, 0.03, px), kn = 1.0 - smoothstep(0.008, 0.03, px);
      float nv = u.y / mix(0.25, 0.4, h2) + h * 7.0, nf = abs(fract(nv) - 0.5);
      float seg = hh12(vec2(id, floor(nv) + 41.0));
      float tone = (0.72 + 0.4 * h) * (0.93 + 0.14 * seg);
      base *= mix(vec3(1.0), mix(vec3(1.0), vec3(0.86, 1.02, 0.62), step(0.8, h2) * 0.3), kc);
      float node = smoothstep(0.455, 0.485, nf) * kn;
      // (the gap between two canes is 3 mm: under a pixel it is drawn a pixel wide and as much paler, and the canes' roundness
      // stops at five pixels a cane; drawn sharper, the row beats against the screen's columns in great whorls)
      float e = px / 0.024, gw = 0.13 + 1.1 * e, kr = 1.0 - smoothstep(0.004, 0.0095, px);
      float gap = (1.0 - smoothstep(0.0, gw, 1.0 - abs(x))) * min(1.0, 0.15 / gw) * kc;
      float fib = bfN(vec2(u.x / 0.004, u.y / 0.09)) - 0.5;
      k = mix(0.9, tone, kc) * (1.0 - 0.42 * node) * (1.0 - 0.8 * gap) * (1.0 + 0.16 * fib * (1.0 - smoothstep(0.002, 0.005, px)));
      k *= 1.0 - 0.35 * wear * bfN(u * vec2(1.3, 0.6) + 3.0);
      sl.x = 0.85 * x * kr * (1.0 - smoothstep(0.999 - 1.6 * e, 1.0, abs(x)));
      sl.y = 0.35 * node * sign(fract(nv) - 0.5);
    }
  }
`;
