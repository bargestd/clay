// The light a bar's lamps give what stands in it, where they are no real lights: past Quality.lightsRadius, and everywhere
// on Low (docs/worklog/drinks-session.md, 22 Dec 2026). The bar's own walls and counters have it worked into their corners
// (src/render/heroMaterial.ts, wasm/accra-gen lamplight.rs); the goods, the bottles and the ice have it told by stand, in one
// number (wasm/accra-trade/src/barlight.rs), and take it as they would a real lamp's. Nothing by day, nor where no lamp is.

/** GLSL for a vertex shader that knows uNight and uLLFade (materials.ts streetLightUniforms): the number read, at a place in
 *  the world: the way the light comes from, times how much of it comes straight (xyz), and all of it (w) */
export const BAR_LIGHT = /* glsl */ `
    vec4 barLight(float q, vec3 wp) {
      if (q < 1.0 || uNight <= 0.0) return vec4(0.0);
      float t = floor(q / 65536.0) / 255.0, s = mod(floor(q / 2048.0), 32.0) / 31.0;
      float a = mod(floor(q / 32.0), 64.0) * 0.09817477, e = (mod(q, 32.0) - 15.5) / 15.5 * 1.57079633;
      t *= t * 4.0 * uNight;
      if (uLLFade.x > 0.0) t *= smoothstep(0.8 * uLLFade.x, uLLFade.x, length(wp.xz - cameraPosition.xz));
      return vec4(vec3(cos(a) * cos(e), sin(e), sin(a) * cos(e)) * (t * s), t);
    }`;

/** GLSL for either: their colour; what comes back of it off everything else in the room (lamplight.rs ROUND), and from the
 *  lamps that do not all stand one way, on a face looking along `n`; and what is left of the painted pool under them, which
 *  stands for the same lamps */
export const BAR_LIT = /* glsl */ `
    const vec3 BAR_COLOUR = vec3(1.717, 0.85, 0.379);
    float barRound(vec4 b, vec3 n) { return 0.25 * (b.w - length(b.xyz)) + 0.26 * (0.6 * b.w + 0.4 * dot(n, b.xyz)); }
    float barWash(vec4 b) { return 1.0 - 0.7 * min(b.w, 1.0); }`;

/** GLSL: how bright a fridge's lamps are: by day they are little beside it, at night they are what lights the bar's back, as the model's
 *  own lit parts have it (src/render/heroMaterial.ts barLit) */
export const CASE_COLOUR = 'vec3(0.93, 1.0, 1.03)', CASE_ON = 'float caseOn(float night) { return mix(0.40, 1.4, night); }';

/** GLSL: the light in a bar's fridge (blender/lib/bar_parts.py `b_fridge`: white inside, a lamp up each side of its door), which
 *  is no light of the scene: what a white wall there gives back, in the lamps' own measure (CASE_ON). `n`: the way a thing faces, to the shelf's +x, up, and out through the door; `x`: how far along the shelf it
 *  stands; `deep`: 0 in the front line, 1 behind another bottle */
export const CASE_LIGHT = /* glsl */ `
    const vec3 CASE_WHITE = ${CASE_COLOUR};
    const float CASE_LAMP = 0.275;
    float caseLight(vec3 n, float x, float deep) {
      vec2 a = vec2(CASE_LAMP - x, 0.10), b = vec2(-CASE_LAMP - x, 0.10);
      float e = max(dot(n.xz, a), 0.0) / max(dot(a, a), 0.0025) + max(dot(n.xz, b), 0.0) / max(dot(b, b), 0.0025);
      return 0.07 * e * mix(1.0, 0.55, deep) + (0.25 + 0.10 * abs(n.x) + 0.05 * n.y) * mix(1.0, 0.75, deep);
    }`;
