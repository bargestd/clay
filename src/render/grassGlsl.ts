// The grass's look in one place, for the three things that draw grass: the terrain's grass shader (terrain.ts, where the
// ground classes say grass), the hand-built sites' lawns (heroMaterial.ts, the `lawn` finish) and the blades that stand
// on both (grass.ts). Each takes the patches, the green, the share of the ground that is grass and the gusts from here,
// so a blade has the colour of the ground it grows from and the blades are as dense as the ground is green.
// Coordinates are local map metres (x east, y north): vec2(world.x, -world.z).

/** the wind's direction over the grass (east-north-east, the south-westerly sea breeze's downwind side) */
export const GRASS_WIND = [0.82, 0.57] as const;

export const GRASS_GLSL = /* glsl */ `
  float grsHash(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
  float grsNoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(grsHash(i), grsHash(i + vec2(1,0)), u.x), mix(grsHash(i + vec2(0,1)), grsHash(i + vec2(1,1)), u.x), u.y); }
  // patches of a few tens of metres, and smaller ones in them: greener and denser where high
  float grassPatch(vec2 wxz) { return grsNoise(wxz * 0.031) * 0.6 + grsNoise(wxz * 0.19 + 3.1) * 0.4; }
  // lushness from the season's dryness (0 the rains .. 1 harmattan)
  float grassLush(float dry) { return 1.0 - 0.7 * dry; }
  // the grass's colour (linear): straw-olive where the patch is low, deep green where it is high, greener in the rains
  vec3 grassGreen(float pch, float lush) {
    return mix(vec3(0.21, 0.23, 0.085), vec3(0.085, 0.19, 0.04), clamp(smoothstep(0.2, 0.75, pch) * lush + 0.25 * lush, 0.0, 1.0));
  }
  // how much of the ground is grass, from the ground classes' share of grass (g): thinner in the dry season and the low patches
  float grassCover(float g, float pch, float lush) { return g * (0.45 + 0.45 * lush) * (0.7 + 0.3 * smoothstep(0.15, 0.5, pch)); }
  // gusts crossing the grass (0..1): bands of a few tens of metres and smaller, travelling downwind; t in seconds
  float grassGust(vec2 wxz, float t) {
    return grsNoise(wxz * 0.045 + t * vec2(0.42, 0.29)) * 0.65 + grsNoise(wxz * 0.16 + t * vec2(0.9, 0.62)) * 0.35;
  }`;
