// What is drawn on the Sketchfab people's hairstyles, per pixel (Kobina, 19 Oct 2026, with his references: "the men
// shape is like what is in attachment 1 and 2 ... the look of faded hair", laid hair and cornrows for the women, box
// braids, locs). The styles' shapes are made in tools/npc/people/lowhair.py; this draws on them:
// - the men's hairline as a barber lines it up, as sharp as a pixel wherever it is (the surface reaches 4 mm past it,
//   coloured as the skin it lies on), and a fade: the hair thinning down the sides and the back to the line, as dots
//   (stubble) that become their mean once they are smaller than a pixel;
// - plaits (box braids, as tubes up close and as a sheet of them further out; cornrows; the braids lying on the head),
//   gelled lines combed to where the hair is gathered, curls, waves: a shade and a relief, the relief lighting the pixel
//   as a bump, each faded to its mean before it is finer than a pixel.
// Kobina, the same day: hand-edited hair (the men's line a path he moves, src/npc/hair.ts; a style's pieces moved and
// sized: hairPiece), no skin at a hairstyle's edge (what is not hair is cut away: hairCut; a hairstyle, a beard, the
// brows and the lashes are a draw of their own that does it, the body's draw keeps its depth test early), brows that
// look like brows and lashes like lashes (hairBrow, hairLash: drawn on patches of their own, lowhair.py).
// One GLSL source for the game (src/npc/materials.ts) and the editor's preview (src/editor/facePreview.ts).
// Cost: per pixel of a Sketchfab hairstyle at the near and close levels (and the middle level's, which have it): a
// few dozen operations, three times where there is relief (cornrows, plaits); the line one interpolation of twelve
// knots twice; a brow's or a lash's pixel a few dozen. Nothing at the far level, nothing on the CPU.

/** a hairstyle part's kind (the high byte of `aHair`: lowhair.py K_*) */
export const HK = { brows: 2, lashes: 4, loc: 10, braid: 12, sheet: 13, sleek: 14, rows: 15, boxes: 16, fall: 17, piece: 18 } as const;
/** a hairstyle's surface's or a beard's height over the head, in the vertex's byte (pack_models.py) */
export const LIFT_UNIT = 0.00025;
/** a plait's length along it, in the vertex's byte (lowhair.py S_UNIT), and braids across a sheet (SHEET_UNIT) */
export const S_UNIT = 0.003;
export const SHEET_UNIT = 32;

/** people.json `hair` (lowhair.py hairstyles' info): the men's hairline and head's centre; each sex's styles' poles */
export interface HairMeta {
  m?: { lineup?: number[][]; lineMin?: number[][]; centre?: number[]; poles?: number[][]; pieces?: number[][][]; brow?: BrowMeta };
  f?: { poles?: number[][]; pieces?: number[][][]; brow?: BrowMeta };
}
/** a sex's brow as the model has it: its inner and outer end (|x| m), half its height at five places along it (m) */
export interface BrowMeta { x: number[]; half: number[] }

import { LINE_KNOTS as LINE_N, PIECES } from './hair';

const f = (x: number) => x.toFixed(5);

/** the GLSL: constants from the pack, `uHairLook` (hair.ts hairLookUniform), and the functions both shaders call */
export function hairLookGlsl(meta: HairMeta | null | undefined): string {
  const lc = meta?.m?.centre ?? [0, 0];
  const brow = (b: BrowMeta | undefined) => (b && b.half.length === 5 ? b : { x: [0.02, 0.075], half: [0.005, 0.0045, 0.0035, 0.003, 0.0035] });
  const bm = brow(meta?.m?.brow), bf = brow(meta?.f?.brow);
  const poles = [...(meta?.m?.poles ?? []), ...Array(8).fill(null)].slice(0, 8).concat([...(meta?.f?.poles ?? []), ...Array(8).fill(null)].slice(0, 8))
    .map((p) => (p && p.length >= 8 ? p : [0, 0, 0, 0, 0, 0, 0, 0]));
  return /* glsl */ `
  // the men's hairline (hair.ts hairLineUniform): (degrees round the head from the front, height m) about the head's
  // centre
  uniform vec2 uHairLine[${LINE_N}];
  const vec2 HAIR_LC = vec2(${f(lc[0])}, ${f(lc[1])});
  // the pieces (hair.ts pieceTexture): a row a style, a piece's move and size, then its middle
  uniform highp sampler2D uHairPieces;
  // the brows as the models have them, the man's and the woman's: (inner end, outer end), half their height along them
  const vec2 BROW_X[2] = vec2[2](vec2(${f(bm.x[0])}, ${f(bm.x[1])}), vec2(${f(bf.x[0])}, ${f(bf.x[1])}));
  const float BROW_H[10] = float[10](${[...bm.half, ...bf.half].map(f).join(', ')});
  // each style's poles, the men's eight then the women's: (first pole, the rows' angle), (second pole, a plait's pitch)
  const vec4 HAIR_POLE[32] = vec4[32](${poles.map((p) => `vec4(${f(p[0])}, ${f(p[1])}, ${f(p[2])}, ${f(p[6])}), vec4(${f(p[3])}, ${f(p[4])}, ${f(p[5])}, ${f(p[7])})`).join(', ')});
  // per style: lined up (1), the fade's start above the line and its height (m; 0: no fade), the grain (0 curls, 1 waves)
  uniform vec4 uHairLook[16];

  float hairLineY(float a) {
    float y = uHairLine[0].y;
    for (int i = 1; i < ${LINE_N}; i++)
      if (a > uHairLine[i - 1].x) y = mix(uHairLine[i - 1].y, uHairLine[i].y, clamp((a - uHairLine[i - 1].x) / max(uHairLine[i].x - uHairLine[i - 1].x, 1e-3), 0.0, 1.0));
    return y;
  }
  // a style's piece moved and sized (piece >= 1; style 0 .. 15)
  vec3 hairPiece(int style, int piece, vec3 p) {
    vec4 e = texelFetch(uHairPieces, ivec2(piece - 1, style), 0);
    vec3 c = texelFetch(uHairPieces, ivec2(${PIECES} + piece - 1, style), 0).xyz;
    return c + (p - c) * e.w + e.xyz;
  }
  float hairAngle(vec3 p) { vec2 v = p.xz - HAIR_LC; return degrees(abs(atan(v.x, v.y == 0.0 ? 1e-6 : v.y))); }
  // how thickly a lined-up style's hair grows at p: all of it above its fade, thinning down it to none at the line
  float hairFade(vec3 p, vec4 look) {
    if (look.z <= 0.0) return 1.0;
    float a = hairAngle(p), L = hairLineY(a);
    return mix(1.0, smoothstep(L + look.y, L + look.y + look.z, p.y), smoothstep(uHairLine[2].x - 4.0, uHairLine[2].x + 16.0, a));
  }
  // the line, as sharp as a pixel: 1 inside it, 0 past it (dpx, dpy: p's screen derivatives)
  float hairLine(vec3 p, vec3 dpx, vec3 dpy) {
    vec2 v = p.xz - HAIR_LC;
    float r2 = max(dot(v, v), 1e-6), a = hairAngle(p);
    float sl = (hairLineY(a + 0.5) - hairLineY(max(a - 0.5, 0.0))) / (0.5 + min(a, 0.5));
    float k = 57.29578 * sl / r2 * (v.x < 0.0 ? -1.0 : 1.0);
    vec3 g = vec3(-k * v.y, 1.0, k * v.x);
    return clamp(0.5 + (p.y - hairLineY(a)) / max(abs(dot(g, dpx)) + abs(dot(g, dpy)), 1e-6), 0.0, 1.0);
  }
  // inside the line at all (the vertex's: the far level, which has no art, colours by it)
  float hairInside(vec3 p) { return smoothstep(-0.0015, 0.0015, p.y - hairLineY(hairAngle(p))); }
  float hairH3(vec3 c) { return fract(sin(dot(c, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  float hairH2(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }
  float hairN2(vec2 x) {
    vec2 i = floor(x), u = fract(x); u = u * u * (3.0 - 2.0 * u);
    return mix(mix(hairH2(i), hairH2(i + vec2(1.0, 0.0)), u.x), mix(hairH2(i + vec2(0.0, 1.0)), hairH2(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  // a fade's hairs: d of them, as dots, their mean once a dot is smaller than the pixel
  float hairStipple(vec3 p, float d, float foot) {
    if (d > 0.995) return 1.0;
    float on = hairH3(floor(p / 0.0008)) < d ? 1.0 : 0.0;
    return mix(on, d, smoothstep(0.0004, 0.0016, foot));
  }
  // curls and waves (as the built heads' cropped hair: materials.ts lGrain)
  float hairGrain(vec3 p, float kind) {
    float c = 0.65 + 1.4 * hairN2(vec2(p.x * 700.0 + p.y * 310.0, p.z * 700.0 - p.y * 420.0)) * hairN2(vec2(p.x * 260.0 - p.z * 90.0, p.y * 260.0 + p.z * 120.0));
    if (kind < 0.5) return c;
    float th = atan(p.x, p.z == 0.0 ? 1e-6 : p.z);
    return c * (0.8 + 0.35 * sin(length(vec3(p.x, (p.y - 1.745) * 1.3, p.z + 0.03)) * 640.0 + 2.0 * hairN2(vec2(th * 6.0, p.y * 30.0))));
  }
  // a plait from one side: a across it (-1 .. 1), s along it in pitches: lobes from either edge in turn, leaning back
  // to the middle; its height 0 .. 1
  float hairPlait(float a, float s) {
    float v = fract(s + (a < 0.0 ? 0.0 : 0.5) - 0.55 * abs(a));
    float lobe = sin(3.14159 * v);
    return sqrt(max(1.0 - a * a, 0.0)) * (0.3 + 0.7 * sqrt(max(lobe, 0.0)));
  }
  // the angle round the axis from P1 to P2, the distance from P1, the distance from the axis
  vec3 hairAround(vec3 p, vec3 P1, vec3 P2) {
    vec3 ax = normalize(P2 - P1);
    vec3 up = abs(ax.y) > 0.9 ? vec3(0.0, 0.0, 1.0) : vec3(0.0, 1.0, 0.0);
    up = normalize(up - ax * dot(up, ax));
    vec3 v = p - P1;
    return vec3(atan(dot(v, cross(ax, up)), dot(v, up)), length(v), length(v - ax * dot(v, ax)));
  }
  // a brow on its patch (u along it, 0 its inner end; v across it, m from the model's brow's middle line): how much of
  // the pixel is brow and its shade. F: the face's (thickness, raised m, arched m); w: the woman's. Its outline is the
  // model's brow's, a soft inner end and a tail coming to a point; its hairs rise from the inner end and lie along it
  // towards the tail (the upper ones a little down, the lower a little up), as strokes; their mean, thinner at the edges,
  // once they are finer than the pixel
  float hairBrow(vec2 uv, vec3 F, bool w, float foot, out float shade) {
    vec2 X = BROW_X[w ? 1 : 0];
    int b = w ? 5 : 0;
    float u = uv.x, L = X.y - X.x, x = clamp(u, 0.0, 1.0) * 4.0;
    int i = int(min(floor(x), 3.0));
    float half_ = mix(BROW_H[b + i], BROW_H[b + i + 1], x - float(i)) * F.x;
    half_ *= smoothstep(-0.04, 0.08, u) * (1.0 - smoothstep(0.82, 1.04, u)) * 0.5 + 0.5 * (1.0 - smoothstep(0.9, 1.05, u));
    float xo = (u - 0.5) * L;
    float t = (uv.y - F.y - F.z * max(0.0, 1.0 - pow(xo / 0.03, 2.0))) / max(half_, 1e-4);
    float body = (1.0 - smoothstep(0.7, 1.05, abs(t))) * smoothstep(-0.05, 0.04, u) * (1.0 - smoothstep(0.97, 1.06, u));
    // (the hairs: strokes along a way that turns from up to along the brow)
    float ang = mix(1.25, 0.1 - 0.3 * t, smoothstep(0.05, 0.35, u));
    vec2 d = vec2(cos(ang), sin(ang)), q = vec2(u * L, uv.y);
    float al = dot(q, d), ac = dot(q, vec2(-d.y, d.x)) / 0.00024;
    float k = floor(ac), h = hairH2(vec2(k, 3.1)), seg = fract(al / 0.0045 + h * 7.3);
    float strand = (1.0 - smoothstep(0.18, 0.42, abs(fract(ac) - 0.5))) * smoothstep(0.0, 0.2, seg) * (1.0 - smoothstep(0.7, 1.0, seg));
    strand *= step(hairH2(vec2(k, floor(al / 0.0045 + h * 7.3))), 0.8 - 0.35 * abs(t));
    float fine = 1.0 - smoothstep(0.00012, 0.0004, foot);
    float mean = 1.0 - 0.4 * smoothstep(0.4, 1.0, abs(t)) - 0.2 * smoothstep(0.8, 1.0, u);
    shade = mix(0.62, 0.55 + 0.35 * seg, fine);
    return body * mix(mean, strand, fine);
  }
  // lashes on their strip (u along the lid from its inner corner, v out along them, 1 the longest's tip): how much of
  // the pixel is lash. lng: mascara'd (1) or as they grow (0); dux, duy: uv's screen derivatives. A lash leans out
  // towards the outer corner the further it is from the lid, tapers, and is longest a little past the lid's middle;
  // none once they are finer than the pixel
  float hairLash(vec2 uv, float lng, vec2 dux, vec2 duy, out float shade) {
    float n = 36.0;
    float x = uv.x * n - uv.y * uv.y * (1.5 + 2.5 * uv.x);
    float k = floor(x + 0.5), f = x - k, h = hairH2(vec2(k, 7.7));
    float len = (0.45 + 0.55 * pow(sin(3.14159 * clamp(uv.x * 0.85 + 0.12, 0.0, 1.0)), 0.6)) * mix(0.72, 1.0, lng) * (0.82 + 0.18 * h);
    float w = mix(0.11, 0.02, clamp(uv.y / len, 0.0, 1.0)) * mix(1.0, 1.35, lng);
    float aa = max(length(vec2(dux.x, duy.x)) * n, 1e-4);
    shade = 0.75 + 0.25 * h;
    return (1.0 - smoothstep(w - aa, w + aa, abs(f))) * (1.0 - smoothstep(len - 0.04, len, uv.y)) * (w > aa * 0.6 ? 1.0 : w / (aa * 0.6));
  }
  // whether a pixel of a cut-away draw is kept: how much of it is hair against a threshold dithered over the screen
  // (px: the pixel, gl_FragCoord.xy)
  bool hairCut(float cover, vec2 px) { return cover < 0.5 + 0.3 * (hairH2(floor(px)) - 0.5); }
  // a part's pattern at p (or uv): its relief (0 .. 1), how much is hair (rows part to the scalp), its shade. fine: how
  // much of the pattern a pixel this size can show (0: its mean)
  float hairPattern(float k, vec3 p, vec2 uv, int id, float foot, out float cov, out float shade) {
    cov = 1.0; shade = 1.0;
    vec4 A = HAIR_POLE[id * 2], Bp = HAIR_POLE[id * 2 + 1];
    if (k > 11.5 && k < 13.5) {
      // a braid round (two faces of plait round it), or a sheet of them (uv.x the braids across, whole at each braid)
      float a = k < 12.5 ? (fract(uv.x * 2.0) - 0.5) * 2.0 : (uv.x - floor(uv.x + 0.5)) * 2.0;
      float fine = 1.0 - smoothstep(0.0025, 0.007, foot);
      float h = hairPlait(a, uv.y / 0.0085);
      if (k > 12.5) h *= 1.0 - smoothstep(0.82, 1.0, abs(a));       // (the dark between two in a sheet)
      shade = mix(0.72, 0.42 + 0.58 * h, fine);
      return h * fine;
    }
    if (k > 14.5 && k < 16.5) {
      // cornrows (rows from the brow back) or box braids lying on the head (from the crown): the scalp between rows
      vec3 r = hairAround(p, A.xyz, Bp.xyz);
      float q = r.x / A.w, w = A.w * r.z;                            // (the rows, and one's width here, m)
      float a = (fract(q) - 0.5) * 2.0 / (k < 15.5 ? 0.86 : 0.94);
      float fine = 1.0 - smoothstep(w * 0.12, w * 0.4, foot);
      float on = 1.0 - smoothstep(1.0 - 0.08 / max(fine, 0.08), 1.0, abs(a));
      float h = hairPlait(clamp(a, -1.0, 1.0), r.y / Bp.w + 0.37 * floor(q)) * on;
      cov = mix(k < 15.5 ? 0.88 : 0.96, on, fine);
      shade = mix(0.75, 0.45 + 0.55 * h, fine);
      return h * fine;
    }
    if (k > 13.5 && k < 14.5) {
      // gelled: fine lines combed towards where it is gathered
      vec3 r = hairAround(p, A.xyz, Bp.xyz);
      float fine = 1.0 - smoothstep(0.0006, 0.002, foot);
      float n = hairN2(vec2(r.x / A.w, r.y * 30.0)) * 0.7 + hairN2(vec2(r.x / A.w * 3.1, r.y * 90.0)) * 0.3;
      shade = mix(1.0, 0.8 + 0.4 * n, fine);
      return n * fine;
    }
    // curls (locs, a ponytail, beards, the men's crops) or waves (a style's surface, as its look has it)
    float fine = 1.0 - smoothstep(0.0008, 0.003, foot);
    shade = mix(1.0, hairGrain(p, k < 0.5 ? uHairLook[id].w : 0.0), fine);
    return 0.0;
  }
  // a hairstyle's pixel: how much of it is hair (x), its shade (y), how rough (z, a factor) and shiny (w, a factor);
  // relief: its height (m) here and a pixel right and down, for hairBump. cover: how much is hair from its vertices
  // (from its edge, or a lined-up style's fade)
  vec4 hairPixel(float k, vec3 p, vec3 dpx, vec3 dpy, vec2 uv, vec2 duvx, vec2 duvy, int id, float cover, float foot, vec4 face, bool woman, out vec3 relief) {
    float cov, shade, c1, s1;
    relief = vec3(0.0);
    // (a brow or a lash: face (thickness, raised m, arched m, long lashes))
    if (k > 1.5 && k < 2.5) { float c = hairBrow(uv, face.xyz, woman, foot, shade); return vec4(c, shade, 1.25, 0.25); }
    if (k > 3.5 && k < 4.5) { float c = hairLash(uv, face.w, duvx, duvy, shade); return vec4(c, shade, 0.8, 0.5); }
    float h = hairPattern(k, p, uv, id, foot, cov, shade);
    if (h > 0.0 || (k > 11.5 && k < 16.5)) {
      float amp = k > 13.5 && k < 14.5 ? 0.00015 : 0.0014;
      relief = amp * vec3(h, hairPattern(k, p + dpx, uv + duvx, id, foot, c1, s1), hairPattern(k, p + dpy, uv + duvy, id, foot, c1, s1));
    }
    // (locs, braids, a ponytail are all hair; a lined-up style's surface has its line and its fade's dots; a beard and a
    // natural hairline come down to the skin from their vertices)
    bool own = k > 9.5 && k < 13.5 || k > 16.5 && k < 18.5;
    if ((k < 0.5 || (k > 13.5 && k < 16.5)) && uHairLook[id].x > 0.5) cover = hairLine(p, dpx, dpy) * hairStipple(p, cover, foot);
    float shine = k > 13.5 && k < 14.5 ? 0.4 : k > 11.5 && k < 13.5 || k > 14.5 && k < 16.5 ? 0.35 : 0.2;
    return vec4((own ? 1.0 : cover) * cov, shade, k > 13.5 && k < 14.5 ? 0.85 : 1.25, shine);
  }
  // the normal with a hairstyle's relief (Mikkelsen's bump mapping): dVx, dVy the view position's screen derivatives
  vec3 hairBump(vec3 n, vec3 relief, vec3 dVx, vec3 dVy, float faceDir) {
    float hx = relief.y - relief.x, hy = relief.z - relief.x;
    if (abs(hx) + abs(hy) < 1e-9) return n;
    vec3 r1 = cross(dVy, n), r2 = cross(n, dVx);
    float det = dot(dVx, r1) * faceDir;
    vec3 m = abs(det) * n - sign(det) * (hx * r1 + hy * r2);
    return dot(m, m) > 1e-20 ? normalize(m) : n;
  }
`;
}
