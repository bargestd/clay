// The hair of the Sketchfab people (Kobina, 18 Oct 2026: "make hair that looks like hair up close and degrades the
// farther the camera is ... like the approach for trees, I don't mind if we have 6 LODs"). A hairstyle or a beard is a
// surface over the bald head (tools/npc/people/lowpoly.py: its colour comes down to the skin's at its edge) and, near
// the camera, layers of it drawn again a little further out each ("shells"), every layer keeping only the pixels that
// fall on a hair: thin coils that taper to their tips, of uneven length, fewer at the hairline, darker near the root.
// From far to near: the plain colour (the far level), the surface (the middle level), the surface with a grain painted
// on it (the near level), and at the close level (within 5 m on High, 7 on Ultra) layers: all of them within 1.5 m,
// fewer further out (half by 3 m, a quarter at 5 m and beyond). Further than that a hair is less than a pixel deep. The
// layers are one instanced draw a variant: the near level's hair's triangles (a quarter of the close level's), drawn
// once a layer for each person (src/npc/life.ts).
// One GLSL source for the game (src/npc/materials.ts) and the editor's preview (src/editor/facePreview.ts).
// Cost: a layer is the hair's triangles again (2,500 a person, every style's and beard's: the ones not worn are nothing
// from the vertex shader's first lines) and the hair's pixels again, a hash and a few dozen operations each; only for
// the people within the close level's reach (a handful), nothing on Low and Medium (Quality.hairShells).

/** a twist painted along plaits and locs (they hang, so it runs round them as they go down), gone before it is finer
 *  than a pixel: `foot` the metres a pixel covers */
export const TWIST_GLSL = /* glsl */ `
  float hairTwist(vec3 p, float foot) {
    float s = sin(p.y * 260.0 + (p.x + p.z) * 330.0);
    return mix(1.0, 0.68 + 0.32 * smoothstep(-0.45, 0.45, s), 1.0 - smoothstep(0.0015, 0.004, foot));
  }
`;

export const SHELL_GLSL = /* glsl */ `
  float hairHash(vec3 c) { return fract(sin(dot(c, vec3(127.1, 311.7, 74.7))) * 43758.5453); }
  // how many of a level's K layers a person at d metres has: all within full metres, fewer further out, never fewer
  // than K x least
  float shellCount(float K, float d, float full, float least) {
    return ceil(K * clamp(full / max(d, 1e-3), least, 1.0));
  }
  // whether this pixel of the layer at height t (0 at the root, 1 at the tip) is on a hair, and the hair's own shade.
  // p: the place on the hair's surface under it (m, the rest pose), n: the surface's way out there, cell: the spacing of
  // the hairs (m), dens: how many there are (0 .. 1), curl: how tightly they coil (0 .. 1)
  float hairStrand(vec3 p, vec3 n, float t, float cell, float dens, float curl, out float shade) {
    vec3 tx = normalize(abs(n.y) < 0.9 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
    vec3 ty = cross(n, tx);
    // (a coil: the hair winds round its root as it rises, each a turn of its own)
    float ph = 6.2832 * hairHash(floor(p / (cell * 2.0)));
    float a = t * (2.0 + 16.0 * curl) + ph;
    vec3 q = (p + (tx * sin(a) + ty * cos(a)) * (0.42 * curl * cell)) / cell;
    vec3 c = floor(q), f = q - c;
    float h0 = hairHash(c), h1 = hairHash(c + 17.31), h2 = hairHash(c + 41.7);
    vec3 o = f - (0.5 + 0.5 * (vec3(h0, h1, h2) - 0.5));
    o -= n * dot(o, n);
    float len = 0.55 + 0.45 * hairHash(c + 5.13);
    float r = 0.46 * (1.0 - 0.65 * t / len);
    shade = (0.5 + 0.5 * t) * (0.82 + 0.36 * h1);
    return (h2 < dens && t < len && dot(o, o) < r * r) ? 1.0 : 0.0;
  }
`;
