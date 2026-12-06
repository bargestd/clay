// The one way a tiled texture is sampled (CLAUDE.md, "No texture is ever seen repeating"; Kobina, 5 Dec 2026: "the
// worst one is texture tiling and repetition. i hate it and hence forth we need a rule to make sure it never happens").
//
// Hex tiling (Heitz and Neyret 2018, "High-Performance By-Example Noise using a Histogram-Preserving Blending Operator";
// Mikkelsen 2022, "Practical Real-Time Hex-Tiling"): the world is covered by a grid of hexagonal cells fixed to it, a
// little over half a tile across, and every cell reads the scan shifted by its own random amount and turned by its own
// random angle. A pixel blends the cells round it by weights that are 1 in a cell's middle and fall off sharply (the
// barycentric weights to the 7th power) towards its edge, and the blend keeps the scan's mean and its contrast (Heitz
// and Neyret's variance-preserving blend: the samples' differences from the scan's mean, over the root of the summed
// squared weights, on the mean again), so where cells meet looks as the middle of a cell does. (First the weights were
// moved by the samples' brightness, the lighter one holding on, as Mikkelsen suggests for scans with features: on
// asphalt, black tar and pale stones, every seam came out lighter and smoother than the cells, a network of light
// stars over the car park by the Court from 12 m, 5 Dec 2026.) No two neighbouring cells line up,
// so no grid of the tile forms at any distance: unlike a shift chosen by a smooth noise (IQ's "technique 3", used here
// on 5 Dec 2026 until the car park by the Court showed it), whose places grow without bound where the noise is flat and
// there show the tile plainly.
//
// Cost: a sample of a cell is fetched only where its weight counts (over AT_MIN), so the middle of a cell, most of it,
// fetches once and its edges twice (three times where three cells meet); the scan's mean is one more fetch of its last
// mip (one texel, the same for every pixel). The other maps of the scan (normal, ORM) take the albedo's weights
// (AT_TEX3, AT_NRM3: a normal's slope kept at its strength the same way, about zero), or only the strongest cell's where
// its seam cannot be seen (AT_TEX1, AT_NRM1).
// Derivatives are the tile's own (textureGrad, turned with the cell), so a cell's edge never picks a coarser mip. A
// normal map's (x, y) are turned back onto the surface's axes (atN). Callers that read several layers at one point
// share one grid (atHex once, atAt per layer).
//
// Its look on the screen is checked straight down from 25, 60 and 150 m and from 30 m at a slant (CLAUDE.md).

import * as THREE from 'three';

/** Quality.antiTile, at load, before any material compiles: 0 reads every scan plainly (for measuring only: every
 *  repeat shows). A shader chunk, so every material that takes ANTI_TILE_GLSL follows it with nothing to pass */
export function setAntiTile(on: number): void {
  (THREE.ShaderChunk as Record<string, string>).accra_at_flag = on > 0 ? '' : '#define AT_PLAIN 1';
}
setAntiTile(1);

/** a cell's spacing in tiles of the scan (the grid's vertices this far apart): about half a tile keeps the scan's own
 *  shapes (stones, clods) whole and leaves no room for a repeat */
export const AT_CELL = 0.6;

/** GLSL: AtHex, AtS, atHex, atAt, atPlain, atMix, atDom, atShift, atRot, atRotT, atN and the fetch macros AT_ALB,
 *  AT_TEX3, AT_TEX1, AT_NRM3, AT_NRM1 (sampler2DArray layers; macros, so a sampler array of any precision goes in) */
export const ANTI_TILE_GLSL = /* glsl */ `
  #include <accra_at_flag>
  #define AT_MIN 0.02
  // the three cells round a point: their weights (sum 1) and their vertices on the grid (each cell's turn and shift
  // are worked out from its vertex where a layer is read, atVert: fewer values held across a shader than the turns
  // and shifts themselves)
  struct AtHex { vec3 w; ivec2 v1, v2, v3; };
  // a scan's three coordinates there, the turns they were read with, the weights and what keeps the blend's contrast
  // (1 over the root of the summed squared weights: 1 in a cell's middle, up to 1.73 where three meet)
  struct AtS { vec2 q1, q2, q3, r1, r2, r3; vec3 w; float k; };
  uint atH(ivec2 v) {
    uvec2 u = uvec2(v);
    uint h = (u.x * 0x27d4eb2du) ^ (u.y * 0x165667b1u + 0x9e3779b9u);
    h ^= h >> 15u; h *= 0x2c1b3c6du; h ^= h >> 12u; h *= 0x297a2d39u; h ^= h >> 15u;
    return h;
  }
  // a cell's shift (tiles) and turn (cos, sin): the turn a random direction, a point in the square round the origin
  // pushed out onto the circle (no sine or cosine; the directions a little more often diagonal than not)
  void atVert(ivec2 v, out vec2 r, out vec2 o) {
    uint h = atH(v), g = (h ^ (h >> 16u)) * 0x7feb352du;
    g ^= g >> 15u;
    o = vec2(float(h & 0xffffu), float(h >> 16u)) * (1.0 / 65536.0);
    vec2 d = vec2(float(g & 0xffffu), float(g >> 16u)) * (1.0 / 32768.0) - 1.0;
    r = d * inversesqrt(max(dot(d, d), 1e-4));
  }
  // the cells round p (p in cells: metres over the cell's size, fixed to the world)
  AtHex atHex(vec2 p) {
    vec2 sk = vec2(p.x - 0.57735027 * p.y, 1.15470054 * p.y);
    vec2 b = floor(sk), f = sk - b;
    float fz = 1.0 - f.x - f.y, s = fz < 0.0 ? 1.0 : 0.0, s2 = 2.0 * s - 1.0;
    vec3 w = vec3(-fz * s2, s - f.y * s2, s - f.x * s2);
    ivec2 B = ivec2(b); int i = int(s);
    AtHex h;
    h.v1 = B + ivec2(i, i); h.v2 = B + ivec2(i, 1 - i); h.v3 = B + ivec2(1 - i, i);
    vec3 w2 = w * w;
    w = w2 * w2 * w2 * w;
    h.w = w / (w.x + w.y + w.z);
    return h;
  }
  vec2 atRot(vec2 r, vec2 v) { return vec2(r.x * v.x - r.y * v.y, r.y * v.x + r.x * v.y); }
  vec2 atRotT(vec2 r, vec2 v) { return vec2(r.x * v.x + r.y * v.y, r.x * v.y - r.y * v.x); }
  // a scan at uv (its tile's coordinate) in the cells h; n takes uv to the world's coordinate in tiles (uv + n), whole
  // tiles where the scan's origin follows the floating origin (the turn is taken about the world's origin: precise, as
  // only its fraction is kept). turn false: shifted only (a scan with a direction: the wet sand's streaks)
  AtS atPlain(vec2 uv);
  AtS atAt(AtHex h, vec2 uv, vec2 n, bool turn) {
    #ifdef AT_PLAIN
    return atPlain(uv);
    #else
    AtS a; a.w = h.w; a.k = 1.0;
    vec2 o1, o2, o3;
    atVert(h.v1, a.r1, o1); atVert(h.v2, a.r2, o2); atVert(h.v3, a.r3, o3);
    if (!turn) { a.r1 = vec2(1.0, 0.0); a.r2 = a.r1; a.r3 = a.r1; }
    a.q1 = atRot(a.r1, uv) + fract(atRot(a.r1, n) + o1);
    a.q2 = atRot(a.r2, uv) + fract(atRot(a.r2, n) + o2);
    a.q3 = atRot(a.r3, uv) + fract(atRot(a.r3, n) + o3);
    return a;
    #endif
  }
  // the scan read plainly (paving blocks: each block reads its own patch of it already)
  AtS atPlain(vec2 uv) {
    AtS a; a.q1 = uv; a.q2 = uv; a.q3 = uv; a.r1 = vec2(1.0, 0.0); a.r2 = a.r1; a.r3 = a.r1; a.w = vec3(1.0, 0.0, 0.0); a.k = 1.0;
    return a;
  }
  // the three albedos blended about the scan's mean m, keeping its contrast (the weights of the samples fetched, and the
  // contrast's factor, kept for the scan's other maps)
  vec3 atMix(inout AtS a, vec3 c1, vec3 c2, vec3 c3, vec3 m) {
    vec3 w = a.w * step(vec3(AT_MIN), a.w);
    a.w = w / max(w.x + w.y + w.z, 1e-6);
    a.k = inversesqrt(max(dot(a.w, a.w), 0.3));
    return max(m + (a.w.x * (c1 - m) + a.w.y * (c2 - m) + a.w.z * (c3 - m)) * a.k, vec3(0.0));
  }
  // the strongest cell's coordinate and turn
  void atDom(AtS a, out vec2 q, out vec2 r) {
    if (a.w.x >= max(a.w.y, a.w.z)) { q = a.q1; r = a.r1; } else if (a.w.y >= a.w.z) { q = a.q2; r = a.r2; } else { q = a.q3; r = a.r3; }
  }
  // move every cell's coordinate by d (in uv's axes: a parallax step found in the strongest cell, atRotT)
  void atShift(inout AtS a, vec2 d) { a.q1 += atRot(a.r1, d); a.q2 += atRot(a.r2, d); a.q3 += atRot(a.r3, d); }
  // a normal map's texel: (x, y) decoded and turned back onto the surface's axes; z and w as stored
  vec4 atN(vec4 t, vec2 r) { return vec4(atRotT(r, t.xy * 2.0 - 1.0), t.z, t.w); }
  #define AT_G(s, q, r, L, dx, dy) textureGrad(s, vec3(q, L), atRot(r, dx), atRot(r, dy))
  #define AT_ALBM(c, a, s, L, dx, dy, m) { vec3 c1_ = vec3(0.0), c2_ = vec3(0.0), c3_ = vec3(0.0); if ((a).w.x >= AT_MIN) c1_ = AT_G(s, (a).q1, (a).r1, L, dx, dy).rgb; if ((a).w.y >= AT_MIN) c2_ = AT_G(s, (a).q2, (a).r2, L, dx, dy).rgb; if ((a).w.z >= AT_MIN) c3_ = AT_G(s, (a).q3, (a).r3, L, dx, dy).rgb; c = atMix(a, c1_, c2_, c3_, m); }
  #define AT_ALB(c, a, s, L, dx, dy) AT_ALBM(c, a, s, L, dx, dy, textureLod(s, vec3(0.5, 0.5, L), 16.0).rgb)
  #define AT_TEX3(o, a, s, L, dx, dy) { o = vec4(0.0); if ((a).w.x > 0.0) o += (a).w.x * AT_G(s, (a).q1, (a).r1, L, dx, dy); if ((a).w.y > 0.0) o += (a).w.y * AT_G(s, (a).q2, (a).r2, L, dx, dy); if ((a).w.z > 0.0) o += (a).w.z * AT_G(s, (a).q3, (a).r3, L, dx, dy); }
  #define AT_TEX1(o, a, s, L, dx, dy) { if ((a).w.x >= max((a).w.y, (a).w.z)) o = AT_G(s, (a).q1, (a).r1, L, dx, dy); else if ((a).w.y >= (a).w.z) o = AT_G(s, (a).q2, (a).r2, L, dx, dy); else o = AT_G(s, (a).q3, (a).r3, L, dx, dy); }
  #define AT_NRM3(o, a, s, L, dx, dy) { o = vec4(0.0); if ((a).w.x > 0.0) o += (a).w.x * atN(AT_G(s, (a).q1, (a).r1, L, dx, dy), (a).r1); if ((a).w.y > 0.0) o += (a).w.y * atN(AT_G(s, (a).q2, (a).r2, L, dx, dy), (a).r2); if ((a).w.z > 0.0) o += (a).w.z * atN(AT_G(s, (a).q3, (a).r3, L, dx, dy), (a).r3); o.xy *= (a).k; }
  #define AT_NRM1(o, a, s, L, dx, dy) { if ((a).w.x >= max((a).w.y, (a).w.z)) o = atN(AT_G(s, (a).q1, (a).r1, L, dx, dy), (a).r1); else if ((a).w.y >= (a).w.z) o = atN(AT_G(s, (a).q2, (a).r2, L, dx, dy), (a).r2); else o = atN(AT_G(s, (a).q3, (a).r3, L, dx, dy), (a).r3); }
`;
