// Stone pitching and grouted riprap, in the shader: the one chunk every material that draws stones set in mortar
// includes (the roads' banks and walls, src/render/roadMaterial.ts; the landmarks' "Stone pitching" finish,
// src/render/heroMaterial.ts; the stone-lined drains, src/render/lines.ts). Kobina, 10 Dec 2026: "stone pitching (in
// differed shapes) and grouted rip rap ... should be PBR textures and then we add parallax occlusion mapping (POM)".
// The research and the decisions: docs/research/stone-surfaces/README.md.
//
// The stones are the cells (README D2): a pattern fixed to the world lays them out, one stone a cell, so no stone repeats
// and none is cut by a seam; each wears the face of a real stone cut out of a CC0 scan (pipeline stones.py: sixteen to a
// layer of the road normal array, each in its own square, read turned, mirrored and shifted its own way); the mortar
// between them is a scan read through the anti-tiling sampler (src/render/antiTile.ts), by the caller. A stone's height is its distance to its
// joint through a rounded rim, with the face's own height on top; the mortar fills the joints to its level.
//
// The depth (README D4): the stone is found once, where the view's ray meets the surface; its outline near there is two
// straight joints (to its two nearest neighbours), so along the ray its distance to the joint is worked out, not
// searched, and each step reads one height from the face. Then the stone is found again where the ray stopped, to
// shade it. ST_RELIEF (a define, Quality.stoneRelief): 0 none, 1 one offset read, 2 and up the most steps of the march,
// fewer looking straight at the surface. ST_METHOD (the technique study, README D6; ?qset=stoneMethod:N): 0 the normal
// only, 1 offset mapping, 2 steep parallax (no last step), 3 parallax occlusion mapping with a secant step, 4 relief
// mapping (the march, then four halvings), 5 as 3 and the stones' own shadows (a march toward the sun).
//
// Inputs (the including shader declares them): ST_N, the road normal array with the stone layers
// (roads_normal_stones.ktx2: x, y, height, the face's lightness), as a #define naming its sampler; ANTI_TILE_GLSL
// before this (atH, the hash).
//
// Cost (measured: docs/research/stone-surfaces/04-measured.md): the stone search (nine hashes) once or twice, the
// face's colour, normal and ORM once, a march of one height read a step.

/** the road arrays' layers (pipeline textures.py LAYERS): the two kinds of stone faces, and the mortar's scan (the old
 *  concrete, Concrete044D) */
export const STONE_LAYER = { pitch: 11, riprap: 12, mortar: 4 };
/** metres the mortar's scan covers (roadMaterial.ts TILE of concrete_old) */
export const MORTAR_TILE = 2.2;

/** the kinds and their defaults, from the research (01-what-and-where.md): pitching of 150 to 450 mm (most 200 to 300)
 *  flush in 30 to 60 mm of pale mortar; grouted riprap of 230 to 380 mm standing 50 to 100 mm out of grey grout */
export interface StoneLook {
  /** 0 pitching, 1 grouted riprap */
  kind: number;
  /** 0 polygonal ("crazy paving"), 1 rounded, 2 squared (rough courses), 3 flagstone */
  shape: number;
  /** metres a stone, middle to middle */
  size: number;
  /** metres from the joint's floor to the stone's crown */
  depth: number;
  /** the joint's width, metres */
  joint: number;
  /** the mortar's level, 0 (the joint's floor) to 1 (the crowns) */
  mortar: number;
  /** the rim's rounding, metres */
  round: number;
}
export const STONE_KINDS: Record<'pitch' | 'riprap', StoneLook> = {
  pitch: { kind: 0, shape: 0, size: 0.27, depth: 0.05, joint: 0.035, mortar: 0.62, round: 0.035 },
  riprap: { kind: 1, shape: 1, size: 0.32, depth: 0.11, joint: 0.025, mortar: 0.36, round: 0.1 },
};

export const STONE_GLSL = /* glsl */ `
  #ifndef ST_RELIEF
  #define ST_RELIEF 0
  #endif
  #ifndef ST_METHOD
  #define ST_METHOD 3
  #endif
  #define ST_L_PITCH ${STONE_LAYER.pitch}.0
  #define ST_L_RIPRAP ${STONE_LAYER.riprap}.0
  #define ST_L_MORTAR ${STONE_LAYER.mortar}.0
  // (a stone unit on its face's square: the square's half is 0.125, the scanned stone's outline about 0.1 of it)
  #define ST_FACE 0.15
  // a surface's stones (StoneLook in stone.ts, in metres; stoneSurface works in stone units, a stone's spacing 1)
  struct StSurf { float kind, shape, size, depth, joint, mortar, round; };
  // a stone near a point: the search's base cell (whole stone units), its middle from there, its id, and the two
  // joints of its outline nearest the point as lines (a point on each, from the base, and the unit normal into it)
  struct StCell { vec2 b, c; ivec2 id; vec2 m2, n2, m3, n3; };
  struct StOut { vec3 col; vec3 tn; float rough; float ao; float cover; };

  vec4 stH4(ivec2 c) {
    uint h = atH(c + ivec2(7177, 3313));
    uint g = h * 0x9e3779b1u; g ^= g >> 16u; g *= 0x85ebca6bu; g ^= g >> 13u;
    return vec4(float(h & 0xffffu), float(h >> 16u), float(g & 0xffffu), float(g >> 16u)) * (1.0 / 65535.0);
  }
  // the stones' outlines wander (not the straight lines between their middles): two sines a way, out of step
  // (and a finer wobble on top, so no edge runs straight for long: the underpass's west face, sv_21)
  vec2 stWarp(vec2 p, float k) {
    return p + k * vec2(sin(p.y * 2.31 + 1.7 * sin(p.x * 0.93)), sin(p.x * 2.07 + 1.3 * sin(p.y * 1.13)))
             + k * 0.45 * vec2(sin(p.y * 6.1 + 2.0 * sin(p.x * 3.7)), sin(p.x * 5.7 + 2.0 * sin(p.y * 4.3)));
  }
  // polygonal and rounded stones: the nearest of the jittered points round p is the stone; the next two its joints
  StCell stVoronoi(vec2 p, float jit) {
    vec2 b = floor(p), f = p - b;
    float d1 = 9.0, d2 = 9.0, d3 = 9.0;
    vec2 o1 = vec2(0.5), o2 = vec2(0.5), o3 = vec2(0.5);
    ivec2 B = ivec2(b), i1 = B;
    for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
      ivec2 g = ivec2(x, y);
      vec2 r = stH4(B + g).xy;
      vec2 o = vec2(g) + 0.5 + (r - 0.5) * jit;
      vec2 dv = o - f;
      float d = dot(dv, dv);
      if (d < d1) { d3 = d2; o3 = o2; d2 = d1; o2 = o1; d1 = d; o1 = o; i1 = B + g; }
      else if (d < d2) { d3 = d2; o3 = o2; d2 = d; o2 = o; }
      else if (d < d3) { d3 = d; o3 = o; }
    }
    StCell c; c.b = b; c.c = o1; c.id = i1;
    c.n2 = normalize(o1 - o2); c.m2 = (o1 + o2) * 0.5;
    c.n3 = normalize(o1 - o3); c.m3 = (o1 + o3) * 0.5;
    return c;
  }
  // squared stones in rough courses: rows a stone high, each shifted its own way; every unit along a row one stone, or
  // two where its number says (lengths a quarter to one)
  StCell stRows(vec2 p) {
    float row = floor(p.y);
    float sx = stH4(ivec2(911, int(row))).x * 3.0;
    float x = p.x + sx, s0 = floor(x);
    float r0 = stH4(ivec2(int(s0), int(row))).z;
    float cut = s0 + 0.5 + (fract(r0 * 7.31) - 0.5) * 0.5;
    bool split = r0 > 0.55;
    float lo = split && x > cut ? cut : s0, hi = split && x <= cut ? cut : s0 + 1.0;
    StCell c; c.b = vec2(floor(p.x), row);
    float back = sx + c.b.x;                          // (from the row's own axis to the base's)
    c.c = vec2((lo + hi) * 0.5 - back, 0.5);
    c.id = ivec2(int(floor(lo * 4.0)), int(row));
    bool toLo = x - lo < hi - x;
    c.n2 = toLo ? vec2(1.0, 0.0) : vec2(-1.0, 0.0);
    c.m2 = vec2((toLo ? lo : hi) - back, 0.5);
    bool toBed = p.y - row < 0.5;
    c.n3 = toBed ? vec2(0.0, 1.0) : vec2(0.0, -1.0);
    c.m3 = vec2(c.c.x, toBed ? 0.0 : 1.0);
    return c;
  }
  StCell stCell(StSurf s, vec2 p) {
    if (s.shape > 1.5 && s.shape < 2.5) return stRows(stWarp(p, 0.03));
    return stVoronoi(stWarp(p, s.shape > 2.5 ? 0.05 : 0.11), s.shape > 0.5 && s.shape < 1.5 ? 0.62 : 0.86);
  }
  // the distance into the stone from its outline's middle line (negative: across the joint, in a neighbour)
  // (a smooth minimum of the two: the corners rounded, as a dressed or worn stone's are)
  float stEdge(StCell c, vec2 p, float k) {
    vec2 l = p - c.b; float a = dot(l - c.m2, c.n2), b = dot(l - c.m3, c.n3);
    float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
    return mix(b, a, h) - k * h * (1.0 - h);
  }
  // how round a kind's corners are (stone units)
  float stCorner(StSurf s) { return s.shape > 0.5 && s.shape < 1.5 ? 0.22 : s.shape > 1.5 && s.shape < 2.5 ? 0.05 : 0.1; }
  // the way the distance grows (the smooth minimum's own blend, so the rim's slope turns smoothly round a corner and
  // shows no crease where the two joints' distances are equal)
  vec2 stEdgeDir(StCell c, vec2 p, float k) {
    vec2 l = p - c.b; float a = dot(l - c.m2, c.n2), b = dot(l - c.m3, c.n3);
    return mix(c.n3, c.n2, clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0));
  }
  // the rim: 0 at the joint's edge, 1 a rounding in; an easing out, so its slope is finite. e: the distance into the
  // stone from its cell's edge, less how much smaller than its cell it was laid
  float stRim(float e, StSurf s) { float t = clamp((e - s.joint * 0.5) / s.round, 0.0, 1.0); return 1.0 - (1.0 - t) * (1.0 - t) * (1.0 - t); }
  // a stone's face: its square in the layer and the map from stone units to the layer's coordinate (turned, mirrored)
  // (g: the stone's own height, how much smaller than its cell it was laid, and its tilt)
  struct StFace { vec2 o; vec2 jx, jy; float L; vec4 r, g; };
  StFace stFace(StCell c, StSurf s) {
    StFace f; f.r = stH4(c.id + ivec2(31, 17)); f.g = stH4(c.id + ivec2(97, 13));
    float a = f.r.x * 6.2831853;
    vec2 rot = vec2(cos(a), sin(a));
    float m = f.r.y > 0.5 ? -1.0 : 1.0;
    // (0.75 of the square a stone unit: the scanned stone's own outline lies a little outside the cell's)
    f.jx = vec2(rot.x * m, rot.y) * ST_FACE; f.jy = vec2(-rot.y * m, rot.x) * ST_FACE;
    float sq = floor(f.r.w * 15.999);
    f.o = (vec2(mod(sq, 4.0), floor(sq / 4.0)) + 0.5 + (f.r.zx - 0.5) * 0.06) * 0.25;
    f.L = s.kind > 0.5 ? ST_L_RIPRAP : ST_L_PITCH;
    return f;
  }
  vec2 stFaceUv(StFace f, StCell c, vec2 p) {
    vec2 l = p - c.b - c.c;
    vec2 uv = l.x * f.jx + l.y * f.jy;
    // (folded back inside the square: a stone's corner past its scanned outline reads the stone again, mirrored, and
    // never the square's edge drawn out)
    vec2 a = abs(uv);
    a = mix(a, 0.236 - a, step(0.118, a));
    uv = sign(uv) * clamp(a, 0.0, 0.118);
    return f.o + uv;
  }
  // the height (0 the joint's floor, 1 the crowns) at p in the stone found, its face's height read once
  // the stone's crown over its middle (0.76 to 0.94) and its tilt across, in height over stone units
  float stCrown(StFace f, StCell c, vec2 p) { return 0.76 + 0.18 * f.g.x + dot(p - c.b - c.c, (f.g.zw - 0.5) * 0.3); }
  // (stones laid smaller than their cells by different amounts: the joints vary from a few centimetres to a hand)
  float stShrink(StFace f) { return f.g.y * f.g.y * 0.16; }
  // (during the march, past the stone's edge is a neighbour's rim: its distance mirrored across the edge, its size and
  // crown the average, its face this one's)
  float stHeight(StCell c, StFace f, StSurf s, vec2 p, vec2 gx, vec2 gy) {
    float e = stEdge(c, p, stCorner(s));
    bool own = e >= 0.0;
    e = own ? e - stShrink(f) : -e - 0.05;
    float face = textureGrad(ST_N, vec3(stFaceUv(f, c, p), f.L), gx, gy).b - 0.5;
    float hs = stRim(e, s) * ((own ? stCrown(f, c, p) : 0.85) + face * (s.kind > 0.5 ? 0.14 : 0.24));
    return max(hs, s.mortar);
  }

  // the surface at pm (metres on the face, along and up), its derivatives on the screen dpx dpy; Vt the eye's direction
  // and Lt the sun's in the face's frame (x along, y up, z out); near: 1 where the stones' detail is drawn, 0 where only
  // their average is (the fade, the caller's); relief: 1 where the depth is stepped, 0 where not; mortarK: the mortar's
  // scan where the pixel is, over the scan's mean (the road shader has read it already: the old concrete, anti-tiled)
  StOut stoneSurface(StSurf s, vec2 pm, vec2 dpx, vec2 dpy, vec3 Vt, vec3 Lt, float near, float relief, vec3 mortarK) {
    StOut o;
    // (in stone units)
    s.joint /= s.size; s.round /= s.size;
    vec2 p = pm / s.size, gx = dpx / s.size, gy = dpy / s.size;
    float depthS = s.depth / s.size;
    // the average, far away: grey stone and pale mortar, how much of each, the joints' shade
    // (from the Alajo bank, sv_51: pale grey stone tops, dark recessed joints, the whole dusted a warm grey-brown; its
    // mean sRGB 131 119 101. The faces' layers have a mean linear albedo of 0.2, granite's is 0.25 to 0.35)
    // the underpass's west face (sv_21, Aug 2024): stones sRGB 150 139 125, the mortar 110 100 85, its depths 86 76 61
    // (riprap's grout: cement, greyer)
    vec3 stoneAvg = vec3(0.29, 0.255, 0.21), mortarAvg = s.kind > 0.5 ? vec3(0.17, 0.158, 0.14) : vec3(0.16, 0.135, 0.1);
    float stoneShare = clamp(1.0 - s.joint * 2.2, 0.5, 0.95);
    if (near <= 0.0) {
      o.col = mix(mortarAvg, stoneAvg, stoneShare); o.tn = vec3(0.0, 0.0, 1.0); o.rough = 0.9; o.ao = 0.85; o.cover = stoneShare;
      return o;
    }
    StCell c = stCell(s, p);
    StFace f = stFace(c, s);
    vec2 fgx = gx.x * f.jx + gx.y * f.jy, fgy = gy.x * f.jx + gy.y * f.jy;
    float shadow = 1.0;
    #if ST_RELIEF > 0 && ST_METHOD > 0
    if (relief > 0.0 && Vt.z > 0.02) {
      vec2 par = -Vt.xy / max(Vt.z, 0.22) * depthS * relief;
      // (offset limited to under half a stone: the outline carried from the entry is two straight joints, true only
      // near it; a longer ray would meet stones it does not know and show slivers of them)
      par *= min(1.0, 0.42 / max(length(par), 1e-5));
      #if ST_RELIEF == 1 || ST_METHOD == 1
      // offset mapping: one read, the eye's ray taken to the height there (offset limited)
      float h0 = stHeight(c, f, s, p, fgx, fgy);
      p += par * (1.0 - h0);
      #else
      // the march from the crowns down, a step a read, fewer steps looking straight at the face
      float n = floor(mix(float(ST_RELIEF), max(3.0, float(ST_RELIEF) * 0.3), Vt.z) + 0.5);
      vec2 dP = par / n;
      float dl = 1.0 / n, lay = 0.0, hd = 1.0 - stHeight(c, f, s, p, fgx, fgy), lay0 = 0.0, hd0 = hd;
      vec2 P = p, P0 = p;
      for (int i = 0; i < ST_RELIEF; i++) {
        if (float(i) >= n || lay >= hd) break;
        P0 = P; lay0 = lay; hd0 = hd;
        P += dP; lay += dl;
        hd = 1.0 - stHeight(c, f, s, P, fgx, fgy);
      }
      #if ST_METHOD == 2
      p = P;
      #elif ST_METHOD == 4
      // relief mapping: four halvings between the last step over and the first under
      for (int k = 0; k < 4; k++) {
        vec2 Pm = (P0 + P) * 0.5; float lm = (lay0 + lay) * 0.5;
        float hm = 1.0 - stHeight(c, f, s, Pm, fgx, fgy);
        if (lm >= hm) { P = Pm; lay = lm; } else { P0 = Pm; lay0 = lm; }
      }
      p = P;
      #else
      // the secant: where the ray's line crosses the line between the two heights
      float a = hd - lay, b = hd0 - lay0, t = a / min(a - b, -1e-5);
      p = mix(P, P0, clamp(t, 0.0, 1.0));
      #endif
      #if ST_METHOD == 5
      // the stones' own shadows: from where the ray stopped toward the sun, five reads; a stone higher than the line
      // to the sun shades it, softly by how much
      if (Lt.z > 0.05) {
        float h1 = 1.0 - mix(lay, lay0, clamp(t, 0.0, 1.0));
        vec2 dS = Lt.xy / max(Lt.z, 0.15) * depthS * 0.2;
        float occ = 0.0;
        for (int k = 1; k <= 5; k++) {
          float hk = stHeight(c, f, s, p + dS * float(k), fgx, fgy);
          occ = max(occ, (hk - (h1 + 0.2 * float(k))) * 6.0);
        }
        shadow = 1.0 - 0.55 * clamp(occ, 0.0, 1.0) * relief;
      }
      #endif
      #endif
      // the stone where the ray stopped (it may be the neighbour's rim)
      c = stCell(s, p);
      f = stFace(c, s);
      fgx = gx.x * f.jx + gx.y * f.jy; fgy = gy.x * f.jx + gy.y * f.jy;
    }
    #endif
    // the stone and its joint at p
    float eRaw = stEdge(c, p, stCorner(s)), e = eRaw - stShrink(f);
    vec2 uv = stFaceUv(f, c, p);
    // (one read: the face's slope in x y, its height in blue, its lightness in alpha, the root of its luminance)
    vec4 fn = textureGrad(ST_N, vec3(uv, f.L), fgx, fgy);
    float lum = fn.a * fn.a;
    float rim = stRim(e, s);
    float crown = stCrown(f, c, p);
    float hs = rim * (crown + (fn.b - 0.5) * (s.kind > 0.5 ? 0.14 : 0.24));
    // (the stone's edge against the mortar, softened over a pixel)
    float px = max(length(gx), length(gy));
    float cover = smoothstep(s.mortar - 0.02 - px * 3.0, s.mortar + 0.02 + px * 3.0, hs);
    // the stone's own tone: most grey, some blue-grey, the odd buff or dark one; its own lightness
    vec4 tr = stH4(c.id + ivec2(5, 71));
    vec3 tint = tr.x > 0.94 ? vec3(1.08, 1.0, 0.9) : tr.x < 0.08 ? vec3(0.7, 0.7, 0.72) : mix(vec3(1.0), vec3(0.95, 0.98, 1.04), tr.y);
    vec3 stoneC = vec3(lum * 1.35) * tint * mix(0.85, 1.15, tr.z);
    // the dust over it all, red earth's, more in the hollows of a face and the low ones
    float dust = 0.22 + 0.25 * (1.0 - fn.b) * (1.0 - fn.b);
    stoneC = mix(stoneC, vec3(0.3, 0.22, 0.15) * (0.7 + 0.6 * dot(stoneC, vec3(0.33))), dust);
    // the mortar: the old concrete's scan, anti-tiled on the face, pale grey-beige, darker in the joint's shadow
    // the mortar: its scan's grain (mortarK, the caller's read of it over its mean), pale grey-brown, darker in the
    // joint's shadow
    float mNear = 1.0 - smoothstep(0.02, 0.04, px * s.size);
    vec3 mortarC = mortarAvg * mix(vec3(1.0), mortarK, mNear);
    // the joint's shade: deepest against the stones' sides, the more so the deeper the joint
    // (from the joint's middle, which both stones agree on, so the shade has no step there)
    float jd = 1.0 - clamp(eRaw / (s.joint * 0.5 + 0.05), 0.0, 1.0);
    float aoJ = mix(0.5 + 0.35 * s.mortar, 1.0, jd * 0.6);
    float aoS = mix(0.8, 1.0, rim) * mix(0.72, 1.0, smoothstep(0.15, 0.6, fn.b));
    o.col = mix(mortarC * aoJ, stoneC * aoS, cover) * shadow;
    o.ao = mix(aoJ, aoS, cover);
    o.cover = cover;
    // (crowns worn smoother than the hollows)
    o.rough = mix(0.95, clamp(0.95 - 0.35 * fn.b, 0.62, 0.95), cover);
    // the slopes: the rim falling to the joint (band-limited: a rim narrower than a pixel or two goes flat), the face's
    // own grain turned back onto the face's axes, and each stone tilted a little its own way
    float t = clamp((abs(e) - s.joint * 0.5) / s.round, 0.0, 1.0);
    float drim = 3.0 * (1.0 - t) * (1.0 - t) / s.round * step(0.0, 1.0 - t) * step(0.0001, t);
    float band = clamp(s.round / max(px * 2.0, 1e-5), 0.0, 1.0);
    vec2 sl = stEdgeDir(c, p, stCorner(s)) * drim * depthS * crown * band * cover;
    vec2 fs = (fn.xy * 2.0 - 1.0);
    fs = vec2(dot(fs, f.jx), dot(fs, f.jy)) / ST_FACE;
    // (the riprap scans' creases kept faint: at full strength the boulders read as crumpled paper)
    sl += ((f.g.zw - 0.5) * 0.3 * depthS * rim - fs * (s.kind > 0.5 ? 0.45 : 0.9)) * cover;
    o.tn = normalize(vec3(-sl, 1.0));
    // the detail gives way to the average with the fade
    o.col = mix(mix(mortarAvg, stoneAvg, stoneShare), o.col, near);
    o.tn = normalize(mix(vec3(0.0, 0.0, 1.0), o.tn, near));
    o.ao = mix(0.85, o.ao, near);
    return o;
  }
`;
