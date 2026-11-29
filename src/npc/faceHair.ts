// The hair of the Sketchfab people's faces, per pixel (Kobina, 19 Oct 2026: "make the eye brows look like eye brows and
// lashes look like lashes"): brows and lashes on patches of their own (tools/npc/people/facehair.py) and his beards'
// curls, each faded to its mean before it is finer than a pixel. Their hairstyles are his hair project's cards since
// 19 Nov 2026 (src/hair: "removing the old hairs we had"); this is what was kept of the old hairstyles' look (hairLook.ts).
// A brow's, a lash strip's or a beard's draw cuts away what of it is not hair (faceHairCut): no skin round a brow,
// between the lashes, at a beard's edge. One GLSL source for the game (src/npc/materials.ts) and the editor's preview
// (src/editor/facePreview.ts).
// Cost: per pixel of a brow or a lash strip at the near and close levels a few dozen operations, a beard's a few;
// nothing at the far level, nothing on the CPU.

/** a face part's kind (the high byte of `aHair`: facehair.py K_*) */
export const HK = { brows: 2, lashes: 4 } as const;
/** a beard's height over the face, in the vertex's byte (pack_models.py) */
export const LIFT_UNIT = 0.00025;

/** people.json `hair` (facehair.py): each sex's brow as the model has it */
export interface FaceHairMeta { m?: { brow?: BrowMeta }; f?: { brow?: BrowMeta } }
/** a sex's brow as the model has it: its inner and outer end (|x| m), half its height at five places along it (m) */
export interface BrowMeta { x: number[]; half: number[] }

const f = (x: number) => x.toFixed(5);

/** the GLSL: the brows' shapes from the pack, and the functions both shaders call */
export function faceHairGlsl(meta: FaceHairMeta | null | undefined): string {
  const brow = (b: BrowMeta | undefined) => (b && b.half.length === 5 ? b : { x: [0.02, 0.075], half: [0.005, 0.0045, 0.0035, 0.003, 0.0035] });
  const bm = brow(meta?.m?.brow), bf = brow(meta?.f?.brow);
  return /* glsl */ `
  // the brows as the models have them, the man's and the woman's: (inner end, outer end), half their height along them
  const vec2 BROW_X[2] = vec2[2](vec2(${f(bm.x[0])}, ${f(bm.x[1])}), vec2(${f(bf.x[0])}, ${f(bf.x[1])}));
  const float BROW_H[10] = float[10](${[...bm.half, ...bf.half].map(f).join(', ')});
  float hairH2(vec2 c) { return fract(sin(dot(c, vec2(127.1, 311.7))) * 43758.5453); }
  float hairN2(vec2 x) {
    vec2 i = floor(x), u = fract(x); u = u * u * (3.0 - 2.0 * u);
    return mix(mix(hairH2(i), hairH2(i + vec2(1.0, 0.0)), u.x), mix(hairH2(i + vec2(0.0, 1.0)), hairH2(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  // curls (a beard's)
  float hairCurls(vec3 p) {
    return 0.65 + 1.4 * hairN2(vec2(p.x * 700.0 + p.y * 310.0, p.z * 700.0 - p.y * 420.0)) * hairN2(vec2(p.x * 260.0 - p.z * 90.0, p.y * 260.0 + p.z * 120.0));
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
  // a face's hair's pixel (k its kind: a brow, a lash strip, a beard): how much of it is hair (x), its shade (y), how
  // rough (z, a factor) and shiny (w, a factor). cover: how much is hair from its vertices (a beard's, from its edge);
  // face: the face's (brow thickness, raised m, arched m, long lashes)
  vec4 faceHairPixel(float k, vec3 p, vec2 uv, vec2 duvx, vec2 duvy, float cover, float foot, vec4 face, bool woman) {
    float shade;
    if (k > 1.5 && k < 2.5) { float c = hairBrow(uv, face.xyz, woman, foot, shade); return vec4(c, shade, 1.25, 0.25); }
    if (k > 3.5 && k < 4.5) { float c = hairLash(uv, face.w, duvx, duvy, shade); return vec4(c, shade, 0.8, 0.5); }
    float fine = 1.0 - smoothstep(0.0008, 0.003, foot);
    return vec4(cover, mix(1.0, hairCurls(p), fine), 1.25, 0.2);
  }
`;
}
