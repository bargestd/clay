// The sea bed's own colour in one place (GLSL): the terrain's bed (src/render/terrain.ts), and the sand drifted against the
// foot of a rock (src/render/seaLife/index.ts), which was the bed's old colour typed in a second time and stood round every
// boulder as a grey ring once the two parted (23 Dec 2026).
//
// `d` is the depth of water over it in metres. seaBedOld is the bed as it was: one flat colour from wet sand to dark silt.
// seaBedCol is step 2's (Quality.surf): the beach's own wet sand running on under the water (terrain.ts COAST and the
// shore's sand looks), then, by waist depth, the pale clean sand the waves sort and wash, which is what
// makes shallow water turquoise (Kobina, 22 Dec 2026: "keep the turquoise"; with the damp sand's own colour all the way out
// the water over it was a dark sea green), then silt. The grain, the shells and the ripple marks over it are the terrain's,
// from the beach's own scans.

export const BED_GLSL = /* glsl */ `
  vec3 seaBedOld(float d) { return mix(vec3(0.176, 0.149, 0.105), vec3(0.07, 0.075, 0.065), smoothstep(0.5, 12.0, d)); }
  vec3 seaBedCol(float d) {
    vec3 c = mix(vec3(0.36, 0.285, 0.19), vec3(0.62, 0.55, 0.4), smoothstep(0.0, 0.6, d));
    return mix(c, vec3(0.17, 0.17, 0.135), smoothstep(7.0, 26.0, d));
  }`;

/** 1 while the terrain draws step 2's bed: the rocks' drifts take its colour (one uniform, shared by reference) */
export const bedLook = { value: 0 };

/** how far off what lives on the bed is drawn now (m; src/render/seaLife): the sea's composite lets it go into the water before that (shared by reference) */
export const lifeEnd = { value: 60 };
