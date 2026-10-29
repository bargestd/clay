// A material given to a surface by hand (Kobina, 23 Oct 2026: "when a part/piece is set to own color, we should be able
// to set the color and material and/or texture ... a material and texture editing section in the panel ... generic enough
// so we can reuse it later for other models/assets that are not vehicles"; 24 Oct: remade as a Color / Material /
// Textures panel, "materials like the ones we have for cars and more, and textures like we have for cars and more plus
// settings to customise them"). What it is (`MaterialSpec`), the library the panel offers (`MATERIALS`, `GLASSES`,
// `PATTERNS`, `PALETTE`), how it is kept in the world edits (short keys, `specsFrom` / `specsValue`), how a shader reads it
// (sixteen numbers, `encode`: tools/npc/carpack.py mat_numbers has the same), and its textures, which need no texture
// coordinates: patterns drawn per pixel in the model's own frame, on the plane across the axis the surface faces most
// along, band-limited (each fades to its mean colour before a repeat is a few pixels: nothing shimmers, nothing is
// fetched). The editor's panel for it is src/editor/ui/look; the vehicles' shader reads it in src/npc/materials.ts.

/** the textures a material can have, in the order the panel offers them (0 none; the index is what is saved: new ones
 *  go at the end) */
export const PATTERNS = ['None', 'Brushed metal', 'Leather', 'Carbon fibre', 'Woven fabric', 'Tread plate', 'Perforated', 'Fine grain',
  'Honeycomb mesh', 'Ribbed', 'Hammered', 'Knurled', 'Wood grain', 'Suede', 'Quilted'] as const;
/** each texture's repeat as first chosen (m) */
export const PATTERN_SCALE: readonly number[] = [0.01, 0.012, 0.006, 0.012, 0.004, 0.03, 0.008, 0.004, 0.012, 0.006, 0.01, 0.003, 0.06, 0.003, 0.05];

export interface MaterialSpec {
  name: string;
  /** the library's material it was made from (MATERIALS or GLASSES `id`; '' none): which swatch shows as chosen */
  preset: string;
  /** its colour (sRGB, #rrggbb); glass: its tint */
  colour: string;
  /** 0 mirror-smooth .. 1 chalky */
  rough: number;
  /** 0 dielectric (paint, plastic, rubber) .. 1 metal */
  metal: number;
  /** a clear coat over it, 0 .. 1 */
  coat: number;
  /** how much of the surroundings it shows beyond what its finish gives, 0 .. 2 */
  reflect: number;
  /** glass: how much light it lets through, 0 (black) .. 1 (clear) */
  clear: number;
  /** light of its own colour it gives, 0 .. 4 (a lit strip, a sign) */
  glow: number;
  /** PATTERNS' index, its size (m a repeat), its turn (degrees), how deep its relief is (0 flat .. 3), how strongly it
   *  shows in the colour (0 .. 2) */
  pattern: number;
  scale: number;
  rotate: number;
  relief: number;
  contrast: number;
}

const BASE: Omit<MaterialSpec, 'name' | 'preset' | 'colour'> = { rough: 0.5, metal: 0, coat: 0, reflect: 0, clear: 1, glow: 0, pattern: 0, scale: 0.01, rotate: 0, relief: 1, contrast: 1 };

/** a library entry: a name, a colour and what differs from BASE */
export interface LibraryMaterial { id: string; name: string; spec: Partial<MaterialSpec> & { colour: string } }

/** the materials the panel offers for a solid surface (the swatches show each in its own colour) */
export const MATERIALS: readonly LibraryMaterial[] = [
  { id: 'standard', name: 'Standard', spec: { colour: '#c4c7ca', rough: 0.5 } },
  { id: 'car-paint', name: 'Car paint', spec: { colour: '#a3121b', rough: 0.3, coat: 1, reflect: 0.3 } },
  { id: 'metallic-paint', name: 'Metallic paint', spec: { colour: '#26467f', rough: 0.38, metal: 0.55, coat: 1, reflect: 0.3 } },
  { id: 'matte-paint', name: 'Matte paint', spec: { colour: '#3a3d41', rough: 0.82 } },
  { id: 'chrome', name: 'Chrome', spec: { colour: '#e9ebee', rough: 0.04, metal: 1, reflect: 0.4 } },
  { id: 'brushed-aluminium', name: 'Brushed aluminium', spec: { colour: '#c9ccd1', rough: 0.3, metal: 1, pattern: 1, scale: 0.012 } },
  { id: 'steel', name: 'Steel', spec: { colour: '#8d9298', rough: 0.36, metal: 1 } },
  { id: 'gunmetal', name: 'Gunmetal', spec: { colour: '#3d4046', rough: 0.3, metal: 1 } },
  { id: 'brass', name: 'Brass', spec: { colour: '#c9a14a', rough: 0.22, metal: 1 } },
  { id: 'bronze', name: 'Bronze', spec: { colour: '#9b6945', rough: 0.32, metal: 1 } },
  { id: 'copper', name: 'Copper', spec: { colour: '#c5703e', rough: 0.25, metal: 1 } },
  { id: 'gold', name: 'Gold', spec: { colour: '#e2b14a', rough: 0.16, metal: 1 } },
  { id: 'gloss-plastic', name: 'Gloss plastic', spec: { colour: '#1f2124', rough: 0.14, coat: 0.5 } },
  { id: 'matte-plastic', name: 'Matte plastic', spec: { colour: '#2b2d31', rough: 0.72, pattern: 7, scale: 0.004 } },
  { id: 'powder-coat', name: 'Powder coat', spec: { colour: '#1d1f22', rough: 0.55, coat: 0.2, pattern: 7, scale: 0.003, contrast: 0.6 } },
  { id: 'rubber', name: 'Rubber', spec: { colour: '#151516', rough: 0.92 } },
  { id: 'carbon-fibre', name: 'Carbon fibre', spec: { colour: '#1c1e22', rough: 0.3, coat: 1, pattern: 3, scale: 0.012 } },
  { id: 'leather', name: 'Leather', spec: { colour: '#5b3623', rough: 0.55, pattern: 2, scale: 0.006 } },
  { id: 'quilted-leather', name: 'Quilted leather', spec: { colour: '#2a2220', rough: 0.55, pattern: 14, scale: 0.05 } },
  { id: 'suede', name: 'Suede', spec: { colour: '#2d2b2b', rough: 0.97, pattern: 13, scale: 0.003 } },
  { id: 'fabric', name: 'Fabric', spec: { colour: '#3b3d42', rough: 0.95, pattern: 4, scale: 0.004 } },
  { id: 'wood', name: 'Wood', spec: { colour: '#6e4527', rough: 0.4, coat: 0.6, pattern: 12, scale: 0.06 } },
  { id: 'tread-plate', name: 'Tread plate', spec: { colour: '#aaaeb3', rough: 0.3, metal: 1, pattern: 5, scale: 0.03 } },
  { id: 'honeycomb-grille', name: 'Honeycomb grille', spec: { colour: '#141516', rough: 0.45, coat: 0.3, pattern: 8, scale: 0.012 } },
  { id: 'hammered', name: 'Hammered metal', spec: { colour: '#7d8186', rough: 0.3, metal: 1, pattern: 10, scale: 0.01 } },
  { id: 'glow', name: 'Lit strip', spec: { colour: '#e8f2ff', rough: 0.2, glow: 1.5 } },
];

/** the glasses the Material tab offers after the solid materials, for any surface (Kobina, 24 Oct 2026: "add a glass
 *  material ... with changeable color, opacity etc"): their colour is the tint, `clear` how much shows through (the
 *  panel's Opacity is the rest). A surface given one is drawn as a window (a car's: part Glass, see-through near on High
 *  and Ultra, the cabin behind it) */
export const GLASSES: readonly LibraryMaterial[] = [
  { id: 'glass', name: 'Glass', spec: { colour: '#c9d5d9', rough: 0.02, reflect: 1.3, clear: 0.7 } },
  { id: 'clear-glass', name: 'Clear glass', spec: { colour: '#dfe7ea', rough: 0.02, reflect: 1.5, clear: 0.85 } },
  { id: 'tinted-glass', name: 'Tinted', spec: { colour: '#1c2226', rough: 0.02, reflect: 1.5, clear: 0.45 } },
  { id: 'privacy-glass', name: 'Privacy', spec: { colour: '#0b0d0f', rough: 0.02, reflect: 1.5, clear: 0.15 } },
  { id: 'green-glass', name: 'Green tint', spec: { colour: '#2f4b3b', rough: 0.02, reflect: 1.5, clear: 0.55 } },
  { id: 'blue-glass', name: 'Blue tint', spec: { colour: '#2a3b54', rough: 0.02, reflect: 1.5, clear: 0.5 } },
  { id: 'bronze-glass', name: 'Bronze tint', spec: { colour: '#4b3a28', rough: 0.02, reflect: 1.5, clear: 0.45 } },
  { id: 'mirror-glass', name: 'Mirrored', spec: { colour: '#5d646b', rough: 0.01, reflect: 2, clear: 0.2 } },
  { id: 'frosted-glass', name: 'Frosted', spec: { colour: '#c9d2d6', rough: 1, reflect: 0.8, clear: 0.6 } },
];

/** the colours the Color tab offers, a row each: neutrals, then hues light to deep */
export const PALETTE: readonly (readonly string[])[] = [
  ['#ffffff', '#e4e6e8', '#c4c7ca', '#9a9ea3', '#6e7277', '#45484c', '#26282b', '#0e0f10'],
  ['#f2d4d2', '#e0625c', '#c41e25', '#8e1218', '#5c0d12', '#f7c9a8', '#ef7a2b', '#b84f12'],
  ['#fbeaa0', '#f2c230', '#c99712', '#8a6a0e', '#d8ecc4', '#7cbf4f', '#2f7d32', '#1b4a22'],
  ['#c9e6ee', '#4ab3c8', '#127a8c', '#0c4a55', '#c9d6f2', '#4f7fd8', '#1d4ea8', '#0f2a5c'],
  ['#ddd0ef', '#8f6ccc', '#5a3a96', '#2f1d55', '#ead9c4', '#b08a5e', '#7a5232', '#4a2f1a'],
];

/** a material from the library, named after it */
export function fromLibrary(m: LibraryMaterial): MaterialSpec {
  return { ...BASE, name: m.name, preset: m.id, ...m.spec, scale: m.spec.scale ?? PATTERN_SCALE[m.spec.pattern ?? 0] };
}

export const defaultSpec = (name: string, glass = false): MaterialSpec => ({ ...fromLibrary(glass ? GLASSES[2] : MATERIALS[0]), name });

const GLASS_IDS = new Set(GLASSES.map((g) => g.id));
/** a glass: made from one of GLASSES (its colour, opacity and finish may have been changed since) */
export const isGlass = (m: MaterialSpec | null | undefined): boolean => !!m && GLASS_IDS.has(m.preset);

/** the world edits' form: a JSON string of short keys (as the pieces' are), the order kept */
export function specsFrom(v: unknown): MaterialSpec[] {
  if (typeof v !== 'string') return [];
  try {
    return (JSON.parse(v) as Record<string, unknown>[]).map((o, k) => ({
      name: typeof o.n === 'string' ? o.n : `Material ${k + 1}`, preset: typeof o.p === 'string' ? o.p : '', colour: typeof o.c === 'string' ? o.c : '#808080',
      rough: num(o.r, 0.5), metal: num(o.m, 0), coat: num(o.k, 0), reflect: num(o.f, 0), clear: num(o.o, 1), glow: num(o.g, 0),
      pattern: num(o.t, 0), scale: num(o.s, 0.01), rotate: num(o.a, 0), relief: num(o.b, 1), contrast: num(o.q, 1),
    }));
  } catch { return []; }
}
export const specsValue = (s: readonly MaterialSpec[]): string | undefined => (s.length ? JSON.stringify(s.map((m) => ({
  n: m.name, p: m.preset || undefined, c: m.colour, r: r3(m.rough), m: r3(m.metal), k: r3(m.coat), f: r3(m.reflect), o: r3(m.clear),
  g: m.glow ? r3(m.glow) : undefined, t: m.pattern, s: +m.scale.toFixed(4), a: m.rotate ? r3(m.rotate) : undefined,
  b: m.relief !== 1 ? r3(m.relief) : undefined, q: m.contrast !== 1 ? r3(m.contrast) : undefined,
}))) : undefined);
const num = (v: unknown, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
const r3 = (v: number) => +v.toFixed(3);

/** two materials alike (the same numbers, whatever their names) */
export const sameLook = (a: MaterialSpec, b: MaterialSpec): boolean => JSON.stringify({ ...a, name: '', preset: '' }) === JSON.stringify({ ...b, name: '', preset: '' });

/** an sRGB colour as linear numbers */
export function linear(hex: string): [number, number, number] {
  const h = /^#?([0-9a-f]{6})$/i.exec(hex)?.[1] ?? '808080';
  return [0, 2, 4].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2) as [number, number, number];
}

/** sixteen numbers a material, as a shader reads them (four texels): colour (linear) and how clear; roughness, metal,
 *  coat, reflections; the pattern, its size, its turn (radians), its relief; its contrast, the glow (tools/npc/carpack.py
 *  mat_numbers is the same) */
export const MAT_NUMBERS = 16;
export function encode(m: MaterialSpec): number[] {
  return [...linear(m.colour), m.clear, m.rough, m.metal, m.coat, m.reflect, m.pattern, Math.max(0.001, m.scale), (m.rotate * Math.PI) / 180, m.relief,
    m.contrast, m.glow, 0, 0];
}

/** GLSL: a material's pattern at `p` (the model's frame, m) on a surface facing `n` (the model's frame), `s` m a repeat,
 *  turned `rot` radians in its plane: x the colour's factor, y roughness to add, z a height (m) for the bump
 *  (surfaceBump). `fw` how many repeats a pixel covers (fwidth of the pattern's coordinate): the pattern fades to its
 *  mean before a repeat is three pixels. The caller scales x's and y's departure by the contrast and z by the relief */
export const PATTERN_GLSL = /* glsl */ `
  float sHash(vec2 q) { return fract(sin(dot(q, vec2(127.1, 311.7))) * 43758.5453); }
  float sNoise(vec2 q) { vec2 i = floor(q), f = fract(q); f = f * f * (3.0 - 2.0 * f);
    return mix(mix(sHash(i), sHash(i + vec2(1.0, 0.0)), f.x), mix(sHash(i + vec2(0.0, 1.0)), sHash(i + vec2(1.0)), f.x), f.y); }
  vec2 sPlane(vec3 p, vec3 n) { vec3 a = abs(n); return a.x >= a.y && a.x >= a.z ? p.zy : a.z >= a.y ? p.xy : p.xz; }
  vec3 surfacePattern(float id, vec3 p, vec3 n, float s, float rot, out float fwOut) {
    vec2 q = sPlane(p, n) / s;
    if (rot != 0.0) { float c = cos(rot), si = sin(rot); q = vec2(c * q.x - si * q.y, si * q.x + c * q.y); }
    float fw = length(fwidth(q));
    fwOut = fw;
    float k = 1.0 - smoothstep(0.25, 0.5, fw);          // what of it can be drawn
    vec3 r = vec3(1.0, 0.0, 0.0);
    if (k <= 0.0) return r;
    if (id < 1.5) {                                     // brushed metal: fine streaks along the plane's first axis
      float h = sHash(vec2(floor(q.y * 6.0), 0.0)) * 0.6 + sHash(vec2(floor(q.y * 23.0), 1.0)) * 0.4;
      r = vec3(0.94 + 0.12 * h, 0.06 * (h - 0.5), 0.00004 * h);
    } else if (id < 2.5) {                              // leather: a grain of pebbles, worn on top
      vec2 c = floor(q), f = fract(q) - 0.5;
      vec2 j = vec2(sHash(c), sHash(c + 7.1)) - 0.5;
      float d = length(f - j * 0.5);
      float h = 1.0 - smoothstep(0.15, 0.48, d);
      r = vec3(0.92 + 0.12 * h, 0.12 * (1.0 - h), 0.00025 * h);
    } else if (id < 3.5) {                              // carbon fibre: a 2x2 twill, each tow's sheen across its weave
      vec2 c = floor(q), f = fract(q);
      bool w = mod(c.x + c.y, 2.0) < 1.0;
      float t = w ? f.x : f.y;
      float h = sin(t * 3.14159);
      r = vec3(w ? 0.55 + 0.6 * h : 0.85 - 0.3 * h, -0.08 * h, 0.00008 * h);
    } else if (id < 4.5) {                              // woven fabric: warp over weft
      float h = 0.5 + 0.5 * sin(q.x * 6.2832) * sin(q.y * 6.2832);
      r = vec3(0.88 + 0.2 * h, 0.05, 0.00012 * h);
    } else if (id < 5.5) {                              // tread plate: raised lozenges, two ways in turn
      vec2 c = floor(q), f = fract(q) - 0.5;
      vec2 u = mod(c.x + c.y, 2.0) < 1.0 ? vec2(f.x + f.y, f.x - f.y) : vec2(f.x - f.y, f.x + f.y);
      float h = (1.0 - smoothstep(0.08, 0.14, abs(u.y))) * (1.0 - smoothstep(0.32, 0.4, abs(u.x)));
      r = vec3(1.0 + 0.08 * h, -0.1 * h, 0.0012 * h);
    } else if (id < 6.5) {                              // perforated: round holes, dark
      float d = length(fract(q) - 0.5);
      float hole = 1.0 - smoothstep(0.28, 0.32, d);
      r = vec3(1.0 - 0.85 * hole, 0.2 * hole, -0.0008 * hole);
    } else if (id < 7.5) {                              // a fine grain (moulded plastic, rubber)
      float h = sHash(floor(q * 3.0)) * 0.6 + sHash(floor(q * 9.0) + 3.0) * 0.4;
      r = vec3(0.95 + 0.1 * h, 0.08 * h, 0.00003 * h);
    } else if (id < 8.5) {                              // honeycomb mesh: hexagonal holes, deep and dark, between bars
      vec2 R = vec2(1.0, 1.7320508), H = R * 0.5;
      vec2 a = mod(q, R) - H, b = mod(q - H, R) - H, g = dot(a, a) < dot(b, b) ? a : b;
      vec2 ag = abs(g);
      float d = max(dot(ag, vec2(0.5, 0.8660254)), ag.x);
      float hole = 1.0 - smoothstep(0.36, 0.41, d);
      r = vec3(1.0 - 0.9 * hole, 0.25 * hole, -0.002 * hole);
    } else if (id < 9.5) {                              // ribbed: rounded ribs across
      float h = 0.5 + 0.5 * cos(q.y * 6.2832);
      r = vec3(0.88 + 0.18 * h, 0.06 * (1.0 - h), 0.0008 * h);
    } else if (id < 10.5) {                             // hammered: overlapping round dimples
      vec2 c = floor(q), f = fract(q);
      float d = 1.0;
      for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) {
        vec2 o = vec2(float(x), float(y));
        d = min(d, length(o + vec2(sHash(c + o), sHash(c + o + 3.7)) - f));
      }
      float h = smoothstep(0.0, 0.75, d);
      r = vec3(0.95 + 0.1 * h, 0.05 * (1.0 - h), 0.0006 * h);
    } else if (id < 11.5) {                             // knurled: a diamond crosshatch of ridges
      float h = max(abs(fract(q.x + q.y) - 0.5), abs(fract(q.x - q.y) - 0.5)) * 2.0;
      r = vec3(0.86 + 0.2 * h, 0.1 * (1.0 - h), 0.0005 * h);
    } else if (id < 12.5) {                             // wood grain: rings drawn out along the board, wavering
      float v = q.y + 0.35 * sNoise(vec2(q.x * 0.15, q.y * 0.6)) + 0.08 * sNoise(q * vec2(0.6, 3.0));
      float g = fract(v * 1.5);
      float late = smoothstep(0.0, 0.12, g) * (1.0 - smoothstep(0.45, 1.0, g));
      float fib = sHash(vec2(floor(q.x * 0.3), floor(q.y * 40.0)));
      r = vec3(0.72 + 0.32 * late + 0.06 * fib, 0.1 * (1.0 - late), 0.00004 * late);
    } else if (id < 13.5) {                             // suede: a soft nap, brushed one way
      float h = sNoise(q * vec2(1.5, 5.0)) * 0.7 + sHash(floor(q * 6.0)) * 0.3;
      r = vec3(0.86 + 0.24 * h, 0.03, 0.00002 * h);
    } else {                                            // quilted: puffed diamonds between stitched seams
      vec2 u = vec2(q.x + q.y, q.x - q.y) * 0.70710678, f = fract(u) - 0.5;
      float e = max(abs(f.x), abs(f.y));
      float h = 1.0 - smoothstep(0.15, 0.5, e);
      float seam = 1.0 - smoothstep(0.44, 0.49, e);
      r = vec3(mix(0.62, 0.95 + 0.12 * h, seam), 0.12 * (1.0 - h), 0.004 * h);
    }
    return mix(vec3(1.0, r.y * 0.5, 0.0), r, k);
  }
  // a height on a surface (view space: its place p, its normal n) as a bent normal (the screen's derivatives)
  vec3 surfaceBump(vec3 p, vec3 n, float h) {
    vec3 dx = dFdx(p), dy = dFdy(p);
    float hx = dFdx(h), hy = dFdy(h);
    vec3 r1 = cross(dy, n), r2 = cross(n, dx);
    float det = dot(dx, r1);
    return normalize(abs(det) * n - sign(det) * (hx * r1 + hy * r2));
  }`;
