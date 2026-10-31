// What is drawn on the street people's clothes, per pixel (Kobina, 31 Oct 2026: "In Accra most men wear t shirts and
// jeans, khakis of different colors. some wear shorts, beach shirt and shorts, suits, kaftan. rarely the funny African
// prints. that for women. even the women like to wear casual, non African print clothing too. The african prints you
// made too seem very close to some I've seen you make in other AI made games"). Who wears what is the simulation's
// (wasm/accra-sim ped.rs OUTFITS): this draws it, from the rest pose and the person's numbers, with no texture:
// - everyday cloth: a tee's chest graphic (shapes of our own: a badge, lines of print, a number, a band), stripes, a
//   shirt's checks, a football shirt (its trim and a number on the back), the buttons down a collared shirt, a tie, a
//   suit's lapels, buttons and pockets, a kaftan's embroidered neck, front and cuffs, jeans (twill, the wash on the
//   thighs and knees, the back pockets' stitching), chinos (the crease, the pockets);
// - a beach shirt's leaves and flowers;
// - Ghana's own cloth, each built as the real thing is: wax prints in the wax's language (a dark key outline, colours
//   printed a little off it, the cracks the dye seeps through, dots between the motifs; motifs of our own in the
//   families on Accra's market stalls: ripples in a well, fronds, strings of beads, a tortoise's shell), adinkra cloth
//   (a grid combed into the cloth, each field one stamp in rows: Adinkrahene, Nsoromma, Akoma, Eban, Nkyinkyim), kente
//   (strips a hand wide sewn edge to edge, warp stripes and weft blocks in a checkerboard), a northern smock (narrow
//   strips of thin stripes in few colours). Their colours are whole schemes as the cloths come, not the garment's own.
// Everything fades to its mean colour before it is finer than a pixel (the far level shows that mean from the vertex).
// One source for the game (src/npc/materials.ts) and the editor's people viewer (src/editor/peoplePreview.ts).
// Cost: per pixel of the cloth of a near or middle person who wears a pattern: one branch of a few dozen to about two
// hundred operations (a wax print with its cracks the most); plain cloth one comparison. Nothing at the far level.

/** a pattern (the record: look's print bits and look2's high ones; ped.rs PAT_*) */
export const PAT = {
  plain: 0, graphic: 1, stripes: 2, checks: 3, jersey: 4, beach: 5, smock: 6, kente: 7, ripples: 8, fronds: 9, beads: 10,
  adinkra: 11, shell: 12, kaftan: 13, tie: 14, shirt: 15, jacket: 16, denim: 24, chino: 25,
} as const;
/** the garment switches (tools/npc/people/lowpoly.py G_*, ped.rs G_*), a bit each in look2 from bit 10 */
export const GARMENT = { shorts: 1, sleeves: 2, collar: 4, tunic: 8, jacket: 16, long: 32 } as const;

/** people.json `cloth` (lowpoly.cloth_info): where on the Sketchfab man and woman the shader's places are (m, rest pose) */
export interface ClothMeta {
  /** his tee's neckline at the front and the back, his jacket's button, his wrist, the middle of his and her chest */
  neckF: number; neckB: number; button: number; wrist: number; chestM: number; chestF: number;
}
const CLOTH_DEFAULT: ClothMeta = { neckF: 1.498, neckB: 1.527, button: 1.136, wrist: 0.974, chestM: 1.3, chestF: 1.31 };

const f = (x: number) => x.toFixed(4);
/** a CSS hex colour as the shader's linear one */
function lin(hex: string): string {
  const c = [0, 2, 4].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return `vec3(${c.map(f).join(', ')})`;
}
const arr = (name: string, hexes: string[]) => `const vec3 ${name}[${hexes.length}] = vec3[${hexes.length}](${hexes.map(lin).join(', ')});`;

// Colour schemes as the cloths come (sRGB). Wax prints: ground, key (the outline), first and second fill, in the
// colourings the cloth sellers' stalls are full of
const WAX = [
  ['1b2350', '0b0b10', 'd8a020', 'ece4cf'], ['efe8d6', '1c2554', 'b5281f', 'e0a51c'], ['e0a51c', '2a1508', '1f6a35', 'b5281f'],
  ['6d1428', '0d0a0a', 'e2671c', '2a8f8c'], ['1d6b3a', '0b0d0b', 'f0c22a', 'efeadc'], ['2346a8', '0a0b14', '7fb3e3', 'f2c230'],
  ['e8762a', '3a1a08', 'f3e7cf', '4b1d6b'], ['4a1e6e', '0c0a12', 'e05a86', 'a3c93a'],
];
// kente: four threads' colours (the classic gold, green, red and black first)
const KENTE = [
  ['e5a81c', '1d6b35', 'b3241c', '121212'], ['e5a81c', '22408f', 'f1eadb', '121212'], ['1d6b35', 'e5a81c', '121212', 'b3241c'],
  ['b3241c', 'e5a81c', '1d6b35', '2a1a10'], ['5b2a86', 'e5a81c', '1d6b35', '121212'], ['e5a81c', '2a7fbf', 'b3241c', '121212'],
];
// a northern smock's threads: the ground and its stripes
const SMOCK = [
  ['ece6d6', '1d2c66', '111216'], ['f2f0ea', '121316', 'a8261d'], ['e6dcc4', '5a3a22', '161210'],
  ['eef0f2', '5c86c4', '172552'], ['e8ddc0', '1d6b35', 'b3241c'], ['f2efe6', '23336e', '7a8fb8'],
];
// adinkra cloth: the grounds it is stamped on (the ink is the black of the dye)
const ADINKRA = ['efe6d0', '7a2112', 'b5521c', 'b8862a', '5a0f12', '1c1714', 'e9dcc0', '8a3a14'];
// accents: a graphic's, a jersey's trim, a beach shirt's flowers, a tie, a kaftan's thread
const ACCENT = ['f2efe6', '151517', 'd22d24', 'e8b51e', '1f3f8f', '1d7a45', 'e4672a', '7cc4e8', 'c03a78', '8a1c2c'];
const TIES = ['1b2546', '6a1424', 'a32020', '161618', '24438f', '1d4d2c', 'b8902c', '4a4f58'];
const THREAD = ['c99a2e', 'd7d7d2', '141414', 'b07a1e', '6a1a2a', 'f2efe6'];

/** the GLSL of `clothMean`: a pattern's mean colour (per vertex at the far level; what clothLook fades to) */
export function clothMeanGlsl(): string {
  return /* glsl */ `
  ${arr('C_WAX', WAX.flat())}
  ${arr('C_KENTE', KENTE.flat())}
  ${arr('C_SMOCK', SMOCK.flat())}
  ${arr('C_ADINKRA', ADINKRA)}
  ${arr('C_ACCENT', ACCENT)}
  ${arr('C_TIE', TIES)}
  ${arr('C_THREAD', THREAD)}
  int cPick(float s, int n) { return int(min(floor(s * float(n)), float(n) - 1.0)); }
  // the share of each colour of a scheme, for its mean (ground and the rest)
  vec3 cWax(float s, int i) { return C_WAX[cPick(s, ${WAX.length}) * 4 + i]; }
  vec3 cKente(float s, int i) { return C_KENTE[cPick(s, ${KENTE.length}) * 4 + i]; }
  vec3 cSmock(float s, int i) { return C_SMOCK[cPick(s, ${SMOCK.length}) * 3 + i]; }
  float cLum(vec3 c) { return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
  // the mean of a pattern a person wears (the far level's colour, and what a pattern fades to)
  vec3 clothMean(vec3 c, float id, float s, float shade) {
    if (id > 7.5 && id < 12.5 && id != 11.0) {                 // a wax print
      // (each fill's share of the cloth: ripples, fronds, beads, a tortoise's shell)
      vec2 sh = id < 8.5 ? vec2(0.05, 0.19) : id < 9.5 ? vec2(0.22, 0.22) : id < 10.5 ? vec2(0.1, 0.1) : vec2(0.22, 0.05);
      return shade * (cWax(s, 0) * (1.0 - sh.x - sh.y - 0.12) + cWax(s, 1) * 0.12 + cWax(s, 2) * sh.x + cWax(s, 3) * sh.y);
    }
    if (id > 10.5 && id < 11.5) return shade * mix(C_ADINKRA[cPick(s, ${ADINKRA.length})], vec3(0.012), 0.22);
    if (id > 6.5 && id < 7.5) return shade * (cKente(s, 0) * 0.4 + cKente(s, 1) * 0.25 + cKente(s, 2) * 0.2 + cKente(s, 3) * 0.15);
    if (id > 5.5 && id < 6.5) return shade * (cSmock(s, 0) * 0.55 + cSmock(s, 1) * 0.3 + cSmock(s, 2) * 0.15);
    if (id > 1.5 && id < 2.5) return mix(c, shade * (fract(s * 7.3) < 0.5 ? vec3(0.8) : vec3(0.02, 0.025, 0.06)), 0.35);
    if (id > 2.5 && id < 3.5) return c * 0.8;
    if (id > 4.5 && id < 5.5) return mix(c, shade * vec3(0.12, 0.3, 0.12), 0.3);
    return c;
  }`;
}

/** the GLSL of `clothLook` (per pixel), with the places from the pack; after clothMeanGlsl's */
export function clothLookGlsl(meta: Partial<ClothMeta> | null | undefined): string {
  const m = { ...CLOTH_DEFAULT, ...(meta ?? {}) };
  return /* glsl */ `
  const float C_NECKF = ${f(m.neckF)}, C_NECKB = ${f(m.neckB)}, C_BUTTON = ${f(m.button)}, C_WRIST = ${f(m.wrist)};
  const float C_CHESTM = ${f(m.chestM)}, C_CHESTF = ${f(m.chestF)};
  // (Dave Hoskins' hash without sine: even for small whole numbers, a strip's or a cell's)
  float cHash(vec2 p) { vec3 q = fract(p.xyx * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
  float cNoise(vec2 x) {
    vec2 i = floor(x), u = fract(x); u = u * u * (3.0 - 2.0 * u);
    return mix(mix(cHash(i), cHash(i + vec2(1.0, 0.0)), u.x), mix(cHash(i + vec2(0.0, 1.0)), cHash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  // inside (1) where d < 0, its edge as soft as e
  float cIn(float d, float e) { return 1.0 - smoothstep(-e, e, d); }
  float cLine(float d, float w, float e) { return 1.0 - smoothstep(w - e, w + e, abs(d)); }
  float cBand(float x, float a, float b, float e) { return smoothstep(a - e, a + e, x) - smoothstep(b - e, b + e, x); }
  mat2 cTurn(float a) { float c = cos(a), s = sin(a); return mat2(c, s, -s, c); }
  // a seven-segment digit (0 .. 9) in a 1 x 2 box about the origin, its strokes w wide
  float cDigit(vec2 q, int n, float w, float e) {
    // segments a b c d e f g as bits
    int bits = n == 0 ? 63 : n == 1 ? 6 : n == 2 ? 91 : n == 3 ? 79 : n == 4 ? 102 : n == 5 ? 109 : n == 6 ? 125 : n == 7 ? 7 : n == 8 ? 127 : 111;
    float v = 0.0;
    vec2 a = abs(q);
    // horizontals: a top, g middle, d bottom
    if ((bits & 1) != 0) v = max(v, cIn(max(abs(q.y - 1.0) - w, a.x - 0.5), e));
    if ((bits & 64) != 0) v = max(v, cIn(max(abs(q.y) - w, a.x - 0.5), e));
    if ((bits & 8) != 0) v = max(v, cIn(max(abs(q.y + 1.0) - w, a.x - 0.5), e));
    // verticals: f top left, b top right, e bottom left, c bottom right
    if ((bits & 32) != 0) v = max(v, cIn(max(abs(q.x + 0.5) - w, abs(q.y - 0.5) - 0.5), e));
    if ((bits & 2) != 0) v = max(v, cIn(max(abs(q.x - 0.5) - w, abs(q.y - 0.5) - 0.5), e));
    if ((bits & 16) != 0) v = max(v, cIn(max(abs(q.x + 0.5) - w, abs(q.y + 0.5) - 0.5), e));
    if ((bits & 4) != 0) v = max(v, cIn(max(abs(q.x - 0.5) - w, abs(q.y + 0.5) - 0.5), e));
    return v;
  }
  // the wax's cracks: thin dark veins where the dye got through it, gone before they are finer than a pixel
  float cCrackle(vec2 g, float foot) {
    vec2 q = g * 34.0;
    float n = cNoise(q + 2.7 * vec2(cNoise(q * 0.41 + 5.0), cNoise(q * 0.43 - 3.0)));
    float w = 0.03 + foot * 34.0;
    return (1.0 - smoothstep(0.0, w, abs(n - 0.5))) * (1.0 - smoothstep(0.003, 0.009, foot)) * 0.6;
  }
  // a wax print's layers: the ground, the fills (printed a little off the key), the key and the cracks
  vec3 cWaxLay(float s, float k1, float f1, float f2, float crack, float shade) {
    vec3 c = cWax(s, 0);
    c = mix(c, cWax(s, 2), f1);
    c = mix(c, cWax(s, 3), f2);
    c = mix(c, cWax(s, 1), max(k1, crack * (1.0 - k1) * 0.75));
    return c * shade;
  }
  // an adinkra stamp in a cell (q: m about its middle), filled where it is 1
  float cStamp(vec2 q, int k, float e) {
    float r = length(q);
    if (k == 0) return max(max(cLine(r - 0.0155, 0.0022, e), cLine(r - 0.0095, 0.0022, e)), cIn(r - 0.0042, e));           // Adinkrahene
    if (k == 1) { float a = atan(q.y, q.x); return cIn(r - 0.0165 * (0.62 + 0.38 * pow(abs(cos(a * 4.0)), 3.0)), e) * (1.0 - cIn(r - 0.0032, e)); } // Nsoromma
    if (k == 2) {                                                                                                       // Akoma
      // (a heart, its point down: Inigo Quilez's distance to one, a unit tall)
      vec2 h = vec2(abs(q.x), q.y + 0.0145) / 0.029;
      float d = h.y + h.x > 1.0 ? length(h - vec2(0.25, 0.75)) - 0.35355
        : sqrt(min(dot(h - vec2(0.0, 1.0), h - vec2(0.0, 1.0)), dot(h - 0.5 * max(h.x + h.y, 0.0), h - 0.5 * max(h.x + h.y, 0.0)))) * sign(h.x - h.y);
      return cIn(d * 0.029, e);
    }
    if (k == 3) { vec2 a = abs(q); float o = max(a.x, a.y); return max(cLine(o - 0.0145, 0.0021, e), max(cIn(o - 0.0055, e), cLine(min(a.x, a.y), 0.0016, e) * step(o, 0.0145))); } // Eban
    float z = abs(fract(q.y / 0.012) - 0.5) * 0.012 * 1.6;                                                            // Nkyinkyim
    return cLine(q.x - z + 0.005, 0.0024, e) * step(abs(q.y), 0.018);
  }

  // The cloth's look at a pixel. c: its colour as lit by \`shade\`; p: the rest place; dx, dy: p across the pixel;
  // k: (pattern, the person's seed, garments + 64 for a woman, the region: 1 top, 2 bottom, 5 a jacket)
  vec3 clothLook(vec3 c, vec3 p, vec3 dx, vec3 dy, vec4 k, float shade) {
    int id = int(k.x + 0.5);
    float s = k.y;
    float gb = mod(k.z, 64.0);
    bool woman = k.z > 63.5;
    // metres round a 15 cm torso and up: no seam where the angle wraps; a pixel's reach from quantities that do not jump
    float pz = p.z + (p.z < 0.0 ? -1e-5 : 1e-5);
    float r2 = max(p.x * p.x + pz * pz, 1e-4);
    vec2 g = vec2(atan(p.x, pz) * 0.15, p.y);
    vec2 gx = vec2((pz * dx.x - p.x * dx.z) / r2 * 0.15, dx.y), gy = vec2((pz * dy.x - p.x * dy.z) / r2 * 0.15, dy.y);
    float foot = min(max(max(length(gx), length(gy)), max(length(dx), length(dy))), 1.0);   // (a NaN ends as the mean)
    float e = foot * 0.8 + 0.0002;
    vec3 mean = clothMean(c, k.x, s, shade);
    // (nothing to draw where a pixel is too coarse for the pattern: its mean, before any of the work. The reach each
    // pattern fades out by, as its branch below has it)
    float reach = id == 6 ? 0.04 : id == 7 ? 0.03 : id >= 8 && id <= 12 ? 0.022 : id == 2 ? 0.0165 : id == 4 || id == 11 ? 0.016 : id == 13 || id == 15 ? 0.007 : 0.012;
    if (foot > reach) return mean;
    bool front = p.z > 0.0;
    float s1 = fract(s * 13.7), s2 = fract(s * 7.31), s3 = fract(s * 3.17);
    vec3 col = c;
    float fade = 1.0;                                            // how much of the pattern is drawn (its finest part's)
    if (id == 1) {
      // a tee's chest graphic: shapes of our own, as screen-printed, in ink that stands out from the tee
      float cy = woman ? C_CHESTF : C_CHESTM;
      vec2 q = vec2(p.x, p.y - cy);
      vec3 ink = shade * (cLum(c / max(shade, 0.05)) > 0.3 ? vec3(0.018) : vec3(0.78, 0.77, 0.74));
      vec3 acc = shade * C_ACCENT[cPick(s2, ${ACCENT.length})];
      float a = 0.0, b = 0.0;
      int d = cPick(s1, 4);
      if (!front || abs(q.x) > 0.13) a = 0.0;
      else if (d == 0) {                                          // a badge: a ring, a disc in it, a bar across
        float r = length(q);
        a = max(cLine(r - 0.05, 0.004, e), cIn(max(abs(q.y) - 0.007, abs(q.x) - 0.075), e) * step(0.045, abs(q.x)));
        b = cIn(r - 0.032, e) * (1.0 - cIn(max(abs(q.y) - 0.007, abs(q.x) - 0.075), e));
      } else if (d == 1) {                                        // lines of print: a heavy one, two lighter
        float l1 = cIn(max(abs(q.y - 0.03) - 0.011, abs(q.x) - 0.085), e) * (0.25 + 0.75 * step(0.18, fract(q.x / 0.017 + 0.3)));
        float l2 = cIn(max(abs(q.y + 0.002) - 0.005, abs(q.x + 0.012) - 0.07), e) * step(0.12, fract(q.x / 0.011));
        float l3 = cIn(max(abs(q.y + 0.022) - 0.005, abs(q.x - 0.01) - 0.055), e) * step(0.12, fract(q.x / 0.011 + 0.4));
        a = max(l1, max(l2, l3));
        b = cIn(max(abs(q.y - 0.055) - 0.003, abs(q.x) - 0.085), e);
      } else if (d == 2) {                                        // a number, as a sports tee has
        int n1 = int(floor(s3 * 9.99)), n2 = int(floor(fract(s3 * 17.0) * 9.99));
        float h = 0.032;
        a = max(cDigit((q - vec2(-0.026, 0.0)) / h, n1, 0.16, e / h), cDigit((q - vec2(0.026, 0.0)) / h, n2, 0.16, e / h));
        b = cIn(max(abs(q.y + 0.06) - 0.004, abs(q.x) - 0.06), e);
      } else {                                                    // bands across the chest, all the way round
        a = cIn(abs(p.y - cy - 0.01) - 0.022, e);
        b = cIn(abs(p.y - cy - 0.048) - 0.005, e);
      }
      // (worn: a print that has been washed)
      float worn = 0.82 + 0.18 * cNoise(q * 900.0);
      col = mix(mix(c, acc, b * worn), ink, a * worn);
      fade = 1.0 - smoothstep(0.004, 0.012, foot);
    } else if (id == 2) {
      // stripes round the body: a breton's thin ones to a rugby shirt's broad ones
      float P = mix(0.012, 0.055, s1), duty = mix(0.28, 0.5, s2);
      int ci = cPick(s3, 5);
      vec3 c2 = shade * (ci == 0 ? vec3(0.8, 0.79, 0.76) : ci == 1 ? vec3(0.012, 0.016, 0.045) : ci == 2 ? vec3(0.012) : ci == 3 ? vec3(0.45, 0.03, 0.03) : c / max(shade, 0.05) * 0.35);
      float t = fract(p.y / P);
      float ep = e / P;
      col = mix(c, c2, smoothstep(duty - ep, duty + ep, t) * (1.0 - smoothstep(1.0 - ep, 1.0, t)));
      fade = 1.0 - smoothstep(P * 0.12, P * 0.3, foot);
    } else if (id == 3) {
      // a shirt's checks: dark bands both ways, darker where they cross, a fine light line
      float P = mix(0.024, 0.05, s1);
      vec2 t = fract(vec2(g.x, p.y) / P);
      float ep = e / P;
      float bx = cIn(abs(t.x - 0.5) - 0.18, ep), by = cIn(abs(t.y - 0.5) - 0.18, ep);
      float ln = max(cLine(t.x - 0.08, 0.025, ep), cLine(t.y - 0.08, 0.025, ep));
      col = c * (1.0 - 0.32 * bx - 0.32 * by + 0.12 * bx * by);
      col = mix(col, shade * vec3(0.82), ln * 0.7);
      fade = 1.0 - smoothstep(P * 0.08, P * 0.22, foot);
    } else if (id == 4) {
      // a football shirt: the trim at the neck and the sleeves, panels down the sides, a number on the back, a fine mesh
      vec3 acc = shade * C_ACCENT[cPick(s2, ${ACCENT.length})];
      if (distance(acc, c) < 0.08 * shade) acc = shade * vec3(0.8);
      float neck = mix(C_NECKF, C_NECKB, smoothstep(0.03, -0.05, p.z));
      float trim = cIn(neck - 0.014 - p.y, e) * step(abs(p.x), 0.1);
      float sleeve = step(0.165, abs(p.x)) * cIn(p.y - 1.285, e) * (s1 < 0.5 ? 1.0 : cIn(1.268 - p.y, e));
      float side = cIn(abs(abs(p.x) - 0.135) - 0.01, e) * step(p.y, 1.36) * (1.0 - step(0.165, abs(p.x)));
      float num = 0.0;
      if (p.z < -0.02) {
        int n1 = int(floor(s3 * 2.99)) + 1, n2 = int(floor(fract(s3 * 31.0) * 9.99));
        vec2 q = vec2(-p.x, p.y - 1.25);
        num = max(cDigit((q - vec2(-0.034, 0.0)) / 0.05, n1, 0.17, e / 0.05), cDigit((q - vec2(0.034, 0.0)) / 0.05, n2, 0.17, e / 0.05));
      }
      vec3 ink = cLum(c / max(shade, 0.05)) > 0.35 ? shade * vec3(0.015) : shade * vec3(0.8);
      col = mix(c, acc, max(trim, max(sleeve, side)));
      col = mix(col, ink, num);
      col *= 1.0 - 0.07 * cIn(length(fract(vec2(g.x, p.y) / 0.0018) - 0.5) - 0.22, 0.08) * (1.0 - smoothstep(0.0006, 0.0015, foot));
      fade = 1.0 - smoothstep(0.005, 0.014, foot);
    } else if (id == 5) {
      // a beach shirt: big leaves and flowers scattered, each its own way round
      float S = 0.085;
      vec2 q = g / S;
      q.x += 0.5 * mod(floor(q.y), 2.0);
      vec2 ci = floor(q), fq = (fract(q) - 0.5) * S;
      float h = cHash(ci + floor(s * 97.0));
      vec3 leaf = shade * (cLum(c / max(shade, 0.05)) < 0.12 ? vec3(0.08, 0.36, 0.14) : vec3(0.025, 0.16, 0.06));
      int fi = cPick(fract(h * 5.3 + s2), 5);
      vec3 flower = shade * C_ACCENT[fi == 0 ? 2 : fi == 1 ? 3 : fi == 2 ? 6 : fi == 3 ? 8 : 0];
      if (distance(flower, c) < 0.1 * shade) flower = shade * vec3(0.8, 0.78, 0.7);
      vec2 l = cTurn(h * 6.283) * fq;
      float lf = 0.0, fl = 0.0, rib = 0.0, mid = 0.0;
      if (h < 0.62) {
        // a leaf: long and pointed, a rib down it and its veins, cut in from the edge as a palm's is
        float L = 0.038, W = 0.016;
        float d = abs(l.y) - W * sqrt(max(0.0, 1.0 - (l.x / L) * (l.x / L)));
        float cut = step(0.62, fract(l.x / 0.009 + abs(l.y) / 0.012)) * step(0.45 * W, abs(l.y));
        lf = cIn(d, e) * (1.0 - cut * 0.85);
        rib = cLine(l.y, 0.0012, e) * step(abs(l.x), L);
      } else if (h < 0.9) {
        // a flower: five round petals, a dark eye and its stamen
        float r = length(l), a = atan(l.y, l.x);
        fl = cIn(r - 0.02 * (0.6 + 0.4 * abs(cos(a * 2.5))), e);
        mid = cIn(r - 0.0045, e);
      }
      col = mix(c, leaf, lf);
      col = mix(col, leaf * 0.45, rib * lf);
      col = mix(col, flower, fl);
      col = mix(col, shade * vec3(0.55, 0.05, 0.04), mid);
      fade = 1.0 - smoothstep(0.004, 0.011, foot);
    } else if (id == 6) {
      // a northern smock: strips a few fingers wide sewn together, each of thin stripes woven in few colours
      float W = 0.058;
      float strip = floor(g.x / W), kind = mod(strip, 2.0);
      float band = floor(g.x / 0.0042);
      float t = cHash(vec2(mod(band, 13.0) + 17.0 * kind, floor(s * 31.0) + 3.0));
      vec3 col0 = cSmock(s, 0), col1 = cSmock(s, 1), col2 = cSmock(s, 2);
      // (the strips in turn: one mostly the ground, the other mostly the darker thread)
      vec2 cut = kind < 0.5 ? vec2(0.6, 0.9) : vec2(0.25, 0.78);
      vec3 th = t < cut.x ? col0 : t < cut.y ? col1 : col2;
      vec3 strips = col0 * cut.x + col1 * (cut.y - cut.x) + col2 * (1.0 - cut.y);
      th = mix(strips, th * (0.9 + 0.1 * cNoise(vec2(g.x * 600.0, p.y * 1400.0))), 1.0 - smoothstep(0.0012, 0.0035, foot));
      // (the seam between strips)
      float seam = cLine(fract(g.x / W) - 0.5, 0.47, e / W);
      col = shade * mix(th, col2 * 0.6, (1.0 - seam) * 0.6);
      fade = 1.0 - smoothstep(0.015, 0.04, foot);
    } else if (id == 7) {
      // kente: strips a hand wide sewn edge to edge, blocks down each: warp stripes, then weft bars with a motif, in turn
      // with the strips beside (a checkerboard), the threads of four colours
      float W = 0.092, H = 0.088;
      vec2 cell = floor(vec2(g.x / W, p.y / H)), fq = fract(vec2(g.x / W, p.y / H));
      bool weft = mod(cell.x + cell.y, 2.0) > 0.5;
      vec3 k0 = cKente(s, 0), k1 = cKente(s, 1), k2 = cKente(s, 2), k3 = cKente(s, 3);
      vec3 th;
      float em = e / W * 2.0, ey = e / H * 2.0;
      if (!weft) {
        // warp stripes across the strip, out from its middle (each edge as soft as a pixel)
        float m = abs(fq.x - 0.5) * 2.0;
        th = mix(k1, k3, smoothstep(0.16 - em, 0.16 + em, m));
        th = mix(th, k2, smoothstep(0.24 - em, 0.24 + em, m));
        th = mix(th, k0, smoothstep(0.34 - em, 0.34 + em, m));
        th = mix(th, k3, smoothstep(0.72 - em, 0.72 + em, m));
        th = mix(th, k1, smoothstep(0.8 - em, 0.8 + em, m));
        th = mix(th, k0, smoothstep(0.9 - em, 0.9 + em, m));
      } else {
        float y = abs(fq.y - 0.5) * 2.0;
        th = mix(k0, k2, smoothstep(0.6 - ey, 0.6 + ey, y));
        th = mix(th, k3, smoothstep(0.76 - ey, 0.76 + ey, y));
        // the motif in the block's middle: a stepped diamond in the second colour, its heart in the third
        vec2 q = vec2((fq.x - 0.5) * W, (fq.y - 0.5) * H);
        float dm = abs(q.x) + abs(q.y) * 0.8;
        float stepd = floor(dm / 0.006);
        if (dm < 0.03 && mod(stepd, 2.0) < 1.0) th = k1;
        if (dm < 0.009) th = k2;
      }
      float seam = 1.0 - cLine(fq.x, 0.012, e / W) - cLine(fq.x - 1.0, 0.012, e / W);
      th *= 1.0 - 0.12 * step(0.5, fract(weft ? p.y / 0.0016 : g.x / 0.0016)) * (1.0 - smoothstep(0.0006, 0.0015, foot));
      col = shade * th * mix(0.55, 1.0, clamp(seam, 0.0, 1.0));
      fade = 1.0 - smoothstep(0.012, 0.03, foot);
    } else if (id == 8 || id == 9 || id == 10 || id == 12) {
      // a wax print: motifs of our own in the families on the cloth sellers' stalls
      vec2 off = vec2(0.0024, -0.0018);                          // the fills, printed a little off the key
      float key = 0.0, f1 = 0.0, f2 = 0.0;
      if (id == 8) {
        // ripples in a well: rings round a still middle, in rows, small dots between
        float S = 0.104;
        vec2 q = g / S; q.x += 0.5 * mod(floor(q.y), 2.0);
        vec2 fq = (fract(q) - 0.5) * S, fo = fq + off;
        float d = length(fq), d2 = length(fo);
        key = max(max(cLine(d - 0.013, 0.0016, e), cLine(d - 0.025, 0.0022, e)), max(cLine(d - 0.036, 0.0016, e), cLine(d - 0.046, 0.0028, e)));
        f1 = cIn(d2 - 0.013, e);
        f2 = cBand(d2, 0.025, 0.036, e);
        vec2 dq = (fract(g / 0.011) - 0.5) * 0.011;
        key = max(key, cIn(length(dq) - 0.0017, e) * step(0.05, d));
      } else if (id == 9) {
        // fronds: long leaves in pairs, turned one way and the other by turns, their ribs and veins in the key
        float S = 0.12;
        vec2 q = g / S, ci = floor(q);
        vec2 fq = (fract(q) - 0.5) * S;
        float sgn = mod(ci.x + ci.y, 2.0) < 0.5 ? 1.0 : -1.0;
        for (int j = 0; j < 2; j++) {
          vec2 l = cTurn(0.785 * sgn + float(j) * 1.571) * (fq - vec2(0.012, -0.012) * float(j * 2 - 1));
          vec2 lo = cTurn(0.785 * sgn + float(j) * 1.571) * (fq + off - vec2(0.012, -0.012) * float(j * 2 - 1));
          float L = 0.056, W = 0.022;
          float dd = abs(l.y) - W * sqrt(max(0.0, 1.0 - (l.x / L) * (l.x / L)));
          float ddo = abs(lo.y) - W * sqrt(max(0.0, 1.0 - (lo.x / L) * (lo.x / L)));
          key = max(key, cLine(dd, 0.0016, e));
          key = max(key, cIn(dd, e) * max(cLine(l.y, 0.001, e), cLine(fract((l.x + abs(l.y) * 1.3) / 0.011) - 0.5, 0.05, e / 0.011) * 0.8));
          if (j == 0) f1 = max(f1, cIn(ddo, e)); else f2 = max(f2, cIn(ddo, e));
        }
        vec2 dq = (fract(g / 0.009 + 0.5) - 0.5) * 0.009;
        key = max(key, cIn(length(dq) - 0.0011, e) * (1.0 - max(f1, f2)) * step(0.5, cHash(floor(g / 0.009))));
      } else if (id == 10) {
        // strings of beads: big and small beads in turn on a waving string, the strings in rows
        float R = 0.04;
        float row = floor(p.y / R);
        float y = p.y - (row + 0.5) * R - 0.009 * sin(g.x * 70.0 + row * 1.7);
        float i = floor(g.x / 0.0165);
        float bx = (fract(g.x / 0.0165) - 0.5) * 0.0165;
        float big = mod(i, 2.0) < 0.5 ? 0.0076 : 0.005;
        float d = length(vec2(bx, y)), d2 = length(vec2(bx, y) + off);
        key = max(cLine(d - big, 0.0013, e), cLine(y, 0.0007, e) * step(big, d));
        if (mod(i, 4.0) < 1.5) f1 = cIn(d2 - big, e); else f2 = cIn(d2 - big, e);
      } else {
        // a tortoise's shell: plates of six sides, a plate inside each, a dot in its heart
        float S = 0.04;
        vec2 q = g / S;
        vec2 r = vec2(1.0, 1.732);
        vec2 a = mod(q, r) - r * 0.5, b = mod(q - r * 0.5, r) - r * 0.5;
        vec2 h = dot(a, a) < dot(b, b) ? a : b;
        vec2 ah = abs(h);
        // (how far in from the plate's edge, m; and the same for the fills, off the key)
        float d = (0.5 - max(dot(ah, vec2(0.866, 0.5)), ah.y)) * S;
        vec2 ho = abs(h + off / S);
        float dd = (0.5 - max(dot(ho, vec2(0.866, 0.5)), ho.y)) * S;
        key = max(cLine(d, 0.0022, e), cLine(d - 0.0065, 0.0012, e));
        f1 = cIn(0.0065 - dd, e) * (1.0 - cIn(length(h + off / S) * S - 0.005, e));
        f2 = cIn(length(h * S + off) - 0.0045, e);
      }
      col = cWaxLay(s, key, f1 * (1.0 - key), f2 * (1.0 - key), cCrackle(g, foot), shade);
      fade = 1.0 - smoothstep(0.008, 0.022, foot);
    } else if (id == 11) {
      // adinkra cloth: fields combed into the cloth, each a stamp in rows, in the dye's black on its ground
      vec3 gr = shade * C_ADINKRA[cPick(s, ${ADINKRA.length})];
      vec3 ink = shade * (cLum(gr / max(shade, 0.05)) < 0.03 ? vec3(0.06, 0.035, 0.03) : vec3(0.012, 0.009, 0.008));
      float F = 0.15;
      vec2 fi = floor(vec2(g.x, p.y) / F), fq = fract(vec2(g.x, p.y) / F) * F;
      // the comb's lines: four together round each field
      vec2 bd = min(fq, F - fq);
      float comb = max(step(bd.x, 0.014) * cLine(fract(bd.x / 0.0035) - 0.5, 0.17, e / 0.0035), step(bd.y, 0.014) * cLine(fract(bd.y / 0.0035) - 0.5, 0.17, e / 0.0035));
      int st = int(cHash(fi + floor(s * 53.0)) * 4.99);
      vec2 sq = fq - 0.016;
      float C = (F - 0.032) / 3.0;
      vec2 sc = (fract(sq / C) - 0.5) * C;
      float stamp = all(greaterThan(sq, vec2(0.0))) && all(lessThan(sq, vec2(F - 0.032))) ? cStamp(sc, st, e) : 0.0;
      // (the dye is uneven: a stamp pressed harder or lighter)
      float press = 0.7 + 0.3 * cNoise(floor(sq / C) + fi * 7.0) ;
      col = mix(gr, ink, max(comb, stamp) * press);
      fade = 1.0 - smoothstep(0.006, 0.016, foot);
    } else if (id == 13) {
      // a kaftan: the cloth plain, and embroidered round the neck, down the front and round the cuffs
      vec3 th = shade * C_THREAD[cPick(s1, ${THREAD.length})];
      if (distance(th, c) < 0.12 * shade) th = c * (cLum(c / max(shade, 0.05)) > 0.3 ? 0.45 : 2.2);
      float neck = mix(C_NECKF, C_NECKB, smoothstep(0.03, -0.06, p.z));
      float band = 0.0, u = 0.0;
      float along = g.x;
      if (abs(p.x) < 0.11 && p.y > neck - 0.04) { band = 1.0; u = neck - p.y; }
      if (front && abs(p.x) < 0.018 && p.y > neck - 0.26 && p.y < neck - 0.036) { band = 1.0; u = p.x + 0.018; along = p.y; }
      if (mod(floor(gb / 2.0), 2.0) > 0.5 && abs(p.x) > 0.15 && p.y < C_WRIST + 0.055) { band = 1.0; u = p.y - C_WRIST; along = p.z * 0.6; }
      if (band > 0.5) {
        // two lines along its edges, a zigzag between, a dot in each turn
        float w = 0.036;
        float t = clamp(u / w, 0.0, 1.0);
        float z = abs(fract(along / 0.012) - 0.5) * 2.0;
        float st = max(max(cLine(t - 0.1, 0.035, e / w), cLine(t - 0.9, 0.035, e / w)), cLine(t - (0.25 + 0.5 * z), 0.06, e / w));
        st = max(st, cIn(length(vec2((fract(along / 0.012) - 0.5) * 0.012, (t - 0.5) * w)) - 0.0022, e) * step(z, 0.3));
        st = max(st, cIn(u - 0.004, e));                           // (its edge bound in the thread)
        col = mix(c, th, st * step(u, w) * step(-0.001, u));
      }
      fade = 1.0 - smoothstep(0.0025, 0.007, foot);
    } else if (id == 14) {
      // a plain shirt and its tie: a knot under the collar, the blade widening down to its point above the waist
      vec3 tc = shade * C_TIE[cPick(s1, ${TIES.length})];
      float top = C_NECKF - 0.004, tip = C_BUTTON - 0.035;
      float y = p.y, x = abs(p.x);
      float w = y > top - 0.02 ? 0.009 + 0.004 * (top - y) / 0.02 : mix(0.0075, 0.021, clamp((top - 0.02 - y) / (top - 0.02 - tip - 0.03), 0.0, 1.0));
      if (y < tip + 0.03) w = 0.021 * clamp((y - tip) / 0.03, 0.0, 1.0);
      float tie = front ? cIn(x - w, e) * step(tip, y) * step(y, top) : 0.0;
      // (some with a stripe across them, slanting)
      float stripe = s2 < 0.5 ? cLine(fract((p.x + p.y) / 0.014) - 0.5, 0.12, e / 0.014) : 0.0;
      vec3 t2 = mix(tc, shade * vec3(0.7, 0.68, 0.62), stripe * 0.6);
      t2 *= y > top - 0.02 ? 0.85 : 1.0;
      col = mix(c, t2, tie);
      fade = 1.0 - smoothstep(0.004, 0.012, foot);
    } else if (id == 16) {
      // a suit's jacket: the lapels down the V, two buttons below it, a breast pocket, the pockets' flaps, a pinstripe on some
      float t = clamp((p.y - C_BUTTON) / (C_NECKB - C_BUTTON), 0.0, 1.0);
      float wv = 0.078 * pow(t, 0.85);
      float d = abs(p.x) - wv;
      float lw = 0.03 + 0.012 * t;
      bool lap = front && p.z > 0.01 && d > -0.002 && d < lw && p.y > C_BUTTON + 0.035;
      col = c;
      if (lap) col = c * 1.1;
      float edge = front && p.y > C_BUTTON + 0.035 ? max(cLine(d - lw, 0.0011, e), cLine(d, 0.0008, e)) : 0.0;
      float buttons = front ? max(cIn(length(vec2(p.x + 0.004, p.y - C_BUTTON + 0.004)) - 0.0055, e), cIn(length(vec2(p.x + 0.004, p.y - C_BUTTON + 0.09)) - 0.0055, e)) : 0.0;
      float pocket = front ? cLine(p.y - (C_BUTTON + 0.19), 0.0011, e) * step(0.045, p.x) * step(p.x, 0.105) : 0.0;
      float flap = front ? cLine(p.y - (C_BUTTON - 0.13), 0.0012, e) * step(0.06, abs(p.x)) * step(abs(p.x), 0.15) : 0.0;
      col = mix(col, c * 0.45, max(max(edge, pocket), flap));
      col = mix(col, shade * vec3(0.02), buttons);
      if (s2 < 0.3) col = mix(col, c * 1.6 + shade * 0.03, cLine(fract(g.x / 0.011) - 0.5, 0.045, e / 0.011) * (1.0 - smoothstep(0.0004, 0.0012, foot)) * 0.6);
      fade = 1.0 - smoothstep(0.004, 0.012, foot);
    } else if (id == 24) {
      // jeans: the twill's slant, the wash paler down the thighs and on the knees, the back pockets' stitching
      float tw = cLine(fract((g.x + p.y) / 0.0019) - 0.5, 0.2, e / 0.0019);
      float knee = 0.538 + (woman ? 0.03 : 0.0);
      float wash = smoothstep(-0.01, 0.07, p.z) * (exp(-pow((p.y - 0.74) / 0.11, 2.0)) * 0.9 + exp(-pow((p.y - knee) / 0.045, 2.0)) * 0.7);
      wash *= 0.75 + 0.5 * cNoise(vec2(g.x * 60.0, p.y * 18.0));
      col = mix(c, c * 1.75 + shade * vec3(0.012, 0.018, 0.03), wash * 0.42);
      col *= 1.0 + 0.09 * tw * (1.0 - smoothstep(0.0005, 0.0013, foot));
      // (a back pocket: its sides and its bottom, stitched in a gold thread)
      float ax = abs(p.x), py = p.y - (woman ? 0.93 : 0.875);
      float inside = step(p.z, -0.04) * step(0.028, ax) * step(ax, 0.107) * step(-0.061, py) * step(py, 0.035);
      float pk = inside * max(max(cLine(ax - 0.03, 0.0007, e), cLine(ax - 0.105, 0.0007, e)), cLine(py + 0.06, 0.0007, e));
      col = mix(col, shade * vec3(0.55, 0.36, 0.1), pk * 0.8);
      fade = 1.0 - smoothstep(0.004, 0.01, foot);
    } else if (id == 25) {
      // chinos and a suit's trousers: the crease down the front of each leg, the back pockets' welts
      float lx = woman ? 0.082 : 0.086;
      float cr = front && p.y < 0.86 && p.y > 0.12 ? cLine(abs(p.x) - lx, 0.0018, e + 0.002) : 0.0;
      col = c * (1.0 + 0.16 * cr);
      float py = p.y - (woman ? 0.95 : 0.9);
      col = mix(col, c * 0.5, step(p.z, -0.04) * cLine(py, 0.0009, e) * step(0.04, abs(p.x)) * step(abs(p.x), 0.1));
      col *= 1.0 - 0.05 * cNoise(vec2(g.x, p.y) * 900.0) * (1.0 - smoothstep(0.0005, 0.0015, foot));
      fade = 1.0 - smoothstep(0.004, 0.012, foot);
    }
    // a collared shirt's buttons down the front (not under a tie, nor on a kaftan or a smock; a plain one is pattern 15)
    if (mod(floor(gb / 4.0), 2.0) > 0.5 && k.w < 1.5 && front && id != 14 && id != 13) {
      float y0 = C_NECKF - 0.05;
      float pl = cLine(p.x - 0.011, 0.0007, e) * step(p.y, y0 + 0.04);
      float bt = cIn(length(vec2(p.x, (fract((p.y - y0) / 0.075 + 0.5) - 0.5) * 0.075)) - 0.0034, e) * step(p.y, y0 + 0.003);
      col = mix(col, col * 0.7, pl);
      col = mix(col, mix(col, shade * vec3(0.78), 0.6), bt);
    }
    return mix(mean, col, fade);
  }`;
}
