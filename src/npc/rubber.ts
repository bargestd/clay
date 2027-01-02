// The rubber round a vehicle's doors, lids and windows (Kobina, 31 Dec 2026: "the panel inner lining rubber is a great idea but I don't like the implementation. they appear line
// double lines or mesh. make them flat meshes we add depth to" with "our tricks", the normal map and relief). The mesh is one flat strip along each edge, two triangles a stretch
// (wasm/accra-cabin mend.rs `strip`); what stands on it, a round bulb, a groove and a thin lip, is drawn here by the pixel. A strip is the same all along, so its form is a line,
// not a picture: worked out, never read, with nothing to repeat. How far across the strip a place is comes with the corners (vLUv.x, 0 its lip, 1 its other side; vLUv.z 0.25).
//
// Cost (perf-gate): on a strip's own pixels alone, and only while it is over about three pixels wide: six steps down its form. No read, texture, draw or pass. Elsewhere one test.

/** the form across a strip, in its own widths: how high it stands at `s`, and how steeply it climbs there */
export const RUBBER_GLSL = /* glsl */ `
const float RB_H = 0.26;
float rbRise(float s) { float b = (s - 0.60) / 0.33, l = (s - 0.12) / 0.11; return max(RB_H * sqrt(max(1.0 - b * b, 0.0)), 0.10 * sqrt(max(1.0 - l * l, 0.0))); }
`;
/** after normal_fragment_maps: the eye's way down to the form, how it leans there, and how shut in it is */
export const RUBBER_FORM = /* glsl */ `
        if (vLUv.z > 0.2 && vLUv.z < 0.3) {
          float rw = length(vec2(lPlX.x, lPlY.x)), rn = 1.0 - smoothstep(0.12, 0.34, rw);
          roughnessFactor = 0.58;
          if (rn > 0.0) {
            vec3 ra = cross(lPlB, normal), rb = cross(normal, lPlA), rt = (ra * lPlX.x + rb * lPlY.x);
            rt = normalize(rt * -sign(dot(lPlA, ra)) + 1e-9);   // (vViewPosition runs from the eye's side, so the way across is turned round)
            vec3 re = normalize(vViewPosition);
            float rs = dot(re, rt) / max(abs(dot(re, normal)), 0.25), h = RB_H, q = vLUv.x + rs * h, rp = 1.0;
            for (int i = 0; i < 6; i++) {
              q = vLUv.x + rs * h; float o = h - rbRise(q);
              if (o <= 0.0) { h -= o * 0.5; break; }
              h = max(h - max(o * 0.55, 0.012), 0.0);
            }
            q = clamp(vLUv.x + rs * h, 0.0, 1.0);
            float e = max(0.012, rw), up = rbRise(q), lean = clamp((rbRise(q + e) - rbRise(q - e)) / (2.0 * e), -1.6, 1.6);
            normal = normalize(normal - rt * lean * rn);
            // (light does not get down into the groove, nor to the bulb's foot)
            diffuseColor.rgb *= mix(1.0, 0.25 + 0.75 * smoothstep(0.0, 0.16, up) + 0.35 * smoothstep(0.2, RB_H, up), rn);
          }
        }`;
