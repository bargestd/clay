// Ahenfie Motors' badge on the vehicles (Kobina, 31 Dec 2026: "add the chromium logos to the steering wheel and the front", and "always opt for normal map and POM to save on
// tris"): chrome that stands up out of a flat surface, by the pixel. What it is made from is a small map of how far each spot is from the logo's edge
// (tools/brand/ahenfie.py), so its edges are sharp from as near as the camera goes, its slopes lean by the map's own slope, and the eye's way down into it is marched.
// The map is in the vehicles' atlas (tools/npc/pack_models.py A_BADGE). On the nose it is laid on a patch of the skin or a disc (wasm/accra-cabin mend.rs `hang`; materials.ts), on the wheel on the
// cushion itself, wherever the vehicle has it (cabinShader.ts uInBdg): both are moved by hand on playground/interiors.html.
//
// Cost (perf-gate): on a badge's own pixels alone: 1 read and, where it is over about 25 pixels tall, up to 9 more for its height and 2 for its lean. Nothing elsewhere but
// the test for it. No texture, draw or pass of its own.

/** in the logo's heights: how far the map reaches either side of an edge (tools/brand/ahenfie.py REACH), how high the chrome stands, how wide its slope is; a disc's rim: its radius and half its width */
export const BADGE_GLSL = /* glsl */ `
#ifndef BADGE_ON
#define BADGE_ON
const float BG_R = 0.05, BG_H = 0.036, BG_B = 0.022, BG_DISC = 0.80, BG_RIM = 0.030;
float bgD(float s) { return (s - 0.5) * 2.0 * BG_R; }
float bgRise(float d) { return clamp(d / BG_B, 0.0, 1.0); }
#endif`;

/** the map in the vehicles' atlas (tools/npc/pack_models.py A_BADGE, A_BADGE_AT): half of it, lying on its side */
export const BADGE_ATLAS = /* glsl */ `
#ifndef BADGE_MAP
#define BADGE_MAP
float bgM = 0.0, bgO = 1.0; vec2 bgN = vec2(0.0);
float bgAt(vec2 q, bool disc, float lod) {
  float d = bgD(textureLod(uVehTex, (vec2(59.0, 517.0) + 118.0 * vec2(clamp(q.y, -0.48, 0.68), min(abs(q.x), 0.61))) / 1024.0, lod).g);
  return disc ? max(d, BG_RIM - abs(length(q) - (BG_DISC - BG_RIM))) : d;
}
#endif`;
/** where the atlas is read: vLUv.z 2.4 the logo on the paint, 2.45 on its disc; vLUv.xy the place on it, in its heights */
export const badgeInk = (steps: number): string => /* glsl */ `
          if (vLUv.z > 2.3 && vLUv.z < 2.5) {
            vec3 bq = normalize(cross(lPlA, lPlB)), ba = cross(lPlB, bq), bb = cross(bq, lPlA), bt = normalize(ba * lGx.x + bb * lGy.x), bu = normalize(ba * lGx.y + bb * lGy.y), be = normalize(vViewPosition);
            vec2 p = vLUv.xy; vec3 v = vec3(dot(be, bt), dot(be, bu), abs(dot(be, bq))); bool disc = vLUv.z > 2.42;
            float w = max(length(lGx), length(lGy)), lod = clamp(log2(max(w * 118.0, 1.0)), 0.0, 4.0);${badgeMarch((q) => `bgAt(${q}, disc, lod)`, steps)}
            // (straight on the paint, chrome on silver mirrors what the silver does and was lost in it: the paler the paint, the darker the line it sits in)
            if (!disc) { bgO = pow(bgO, 1.0 + 5.0 * smoothstep(0.04, 0.35, dot(diffuseColor.rgb, vec3(0.333)))); }
            diffuseColor.rgb = mix(diffuseColor.rgb * bgO, vec3(0.83, 0.84, 0.86), bgM);
          }
          else`;
/** and where the normal is */
export const BADGE_FORM = /* glsl */ `
        if (bgM + length(bgN) > 0.0) {
          vec3 qa = cross(lPlB, normal), qb = cross(normal, lPlA), bt = normalize(qa * lPlX.x + qb * lPlY.x), bu = normalize(qa * lPlX.y + qb * lPlY.y);
          normal = normalize(normal + (bt * bgN.x + bu * bgN.y) * bgM);
          roughnessFactor = mix(roughnessFactor, 0.16, bgM); metalnessFactor = mix(metalnessFactor, 0.97, bgM);
        }`;

/** At `p` (a place on the badge in its heights, x across, y up), seen along `v` (towards the eye: across, up, out), a pixel being `w` of a height: leaves `bgM` how much of
 *  it is chrome, `bgN` how its surface leans (across, up), `bgO` how open it is. `at(q)`: the map's distance there; `lod`: its level */
export const badgeMarch = (at: (q: string) => string, steps: number): string => /* glsl */ `
          {
            vec2 q = p; float d = ${at('p')}, near = 1.0 - smoothstep(0.02, 0.045, w);${steps ? /* glsl */ `
            if (near > 0.0) {
              vec2 s = v.xy / max(v.z, 0.22); float H = BG_H * near, h = H, was = H, prev = 0.0;
              for (int i = 0; i < ${steps}; i++) {
                q = p + s * h; d = ${at('q')};
                float over = h - H * bgRise(d);
                if (over <= 0.0) { h = mix(h, was, prev > 0.0 ? clamp(-over / (prev - over), 0.0, 1.0) : 0.0); break; }
                was = h; prev = over; h = max(h - H * ${(1 / (steps - 1)).toFixed(5)}, 0.0);
              }
              q = p + s * h; d = ${at('q')};
            }` : ''}
            float e = max(0.006, w), f = max(w, 0.0015);
            bgM = clamp(0.5 + d / f, 0.0, 1.0);
            // (its top a little domed, so it never mirrors one piece of sky; its slopes by the map's own)
            vec2 g = vec2(${at('q + vec2(e, 0.0)')} - d, ${at('q + vec2(0.0, e)')} - d) / e;
            float edge = smoothstep(-f, f, d) * (1.0 - smoothstep(BG_B - f, BG_B + f, d));
            bgN = -g * edge * 1.25 * near + q * 0.42;
            bgO = mix(0.42, 1.0, smoothstep(0.0, 0.032, -d));
          }`;
