// Retroreflection: what sends light back where it came from (Kobina, 26 Dec 2026: "the surface material has to be reflective
// when light is shined on it day or night like real road signs ... this reflectiveness should be added to lane marking
// material as well"; docs/research/road-signs). Road signs' sheeting and the glass beads in lane paint return a lamp's light
// in a lobe about a degree wide round the way it came, so it reaches an eye beside the lamp and hardly any other.
//
// The light sent back is L = R(a) E: E what falls on it square to the light, a the angle at the surface between the lamp
// and the eye, R a curve after white type III sheeting's (250 candela a lux a square metre at two tenths of a degree, ASTM
// D4956), a little wider than measured; peak / (1 + (a / a0)^2). A film's colour colours it. White paint lit from the wall
// beside it gives 0.25 whatever the angle. Two things are larger than life, both Kobina's (26 Dec 2026): weak light is
// lifted (rtLamps), and the sun comes back over a wide angle (`day`).
//
// Two lights are asked:
//  - the head lamps nearest the eye, by night: RETRO of them, picked once a frame in Rust (wasm/accra-lights retro_lamps)
//    and read from the light block's own tail (llR). Any lamp farther from the eye's line than those returns its light
//    elsewhere. They have no 30 m reach here, as the local lights' have: a sign shows from 150 m, as a real one does. The
//    lamp's beam is glsl.ts's, with the little light a low beam throws above its cut-off, which is what overhead signs
//    are read by;
//  - the sun, by day: its light with its shadow as three hands it to the material (RE_Direct), so a sign or a line lit from
//    behind you comes up brighter than white paint could, more so the nearer the sun is behind your head.
// What comes back is held under `most` (a camera's eye would close: white sheeting full in a car's beam is 40 times the
// brightness of the road), the whole face alike, so its lettering keeps its contrast.
//
// Cost (perf-gate): a material asks for it (retroPatch), nothing else changes; a pixel of it pays the sun's lobe (about 10
// instructions) and, at night with a lamp near, up to four beams (about 35 each), no texture.
interface Shader { fragmentShader: string }

export interface RetroKind {
  /** the curve: its peak (cd a lux a m2) and where it has fallen to half (degrees) */
  peak: number; half: number;
  /** the most it gives back of the lamps' light (the scene's units; a street lamp's pool on the road is about 4), and of the sun's as a share of it (white paint gives 0.25) */
  most: number; sun: number;
  /** by day, what it gives back of the sun over a wide angle (half of it 40 degrees off): not the measured curve, which gives
   *  the sun back only to an eye right under it, but the day's brightness Kobina asked for ("day or night", 26 Dec 2026) */
  day: number;
  /** the light sent back at which it is at seven tenths of that most */
  ref: number;
  /** 1: it gives out as the light comes in slantwise (sheeting: from 30 degrees off, nothing past 65); 0: not (beads, made for grazing light) */
  square: number;
}
/** type III (high intensity) sheeting */
export const SHEETING: RetroKind = { peak: 250, half: 0.45, most: 1.9, ref: 0.35, sun: 0.9, day: 0.55, square: 1 };
/** beads in lane paint: 0.28 cd a lux a m2 at the 1.05 degrees a driver sees the road 30 m ahead under, as new markings measure */
export const BEADS: RetroKind = { peak: 0.55, half: 1.4, most: 2.2, ref: 0.7, sun: 0.3, day: 0.45, square: 0 };

const f = (x: number) => x.toFixed(6);

/** what the material's own shader sets before its lighting: the film's colour, linear, times what the dirt leaves of it (nought: no retroreflection there) */
export const RETRO_PARS = 'vec3 rtFilm = vec3(0.0);';

/** Adds it to a standard material's program (call last in onBeforeCompile): the shader sets `rtFilm` (declared here) for its
 *  pixels. The lamps' part is there where the program has the local lights' block (Quality.lights: ACCRA_LL) */
export function retroPatch(sh: Shader, k: RetroKind): void {
  const a0 = (k.half * Math.PI) / 180;
  const fns = /* glsl */ `
    float rtLobe(vec3 l, vec3 v, vec3 n) {
      vec3 d = l - v;
      float r = ${f(k.peak)} / (1.0 + dot(d, d) * ${(1 / (a0 * a0)).toFixed(3)});
      float c = dot(n, l);
      return r * ${k.square ? 'smoothstep(0.42, 0.87, c)' : 'step(0.0, c)'};
    }
    void RE_Direct_Retro(const in IncidentLight L, const in vec3 gp, const in vec3 gn, const in vec3 gv, const in vec3 gc, const in PhysicalMaterial m, inout ReflectedLight r) {
      RE_Direct_Physical(L, gp, gn, gv, gc, m, r);
      if (rtFilm.r + rtFilm.g + rtFilm.b > 0.0) {
        vec3 d = L.direction - gv; float c = dot(gn, L.direction);
        float b = rtLobe(L.direction, gv, gn) + ${f(k.day)} * smoothstep(0.0, 0.5, c) / (1.0 + dot(d, d) * 2.0);
        r.directDiffuse += rtFilm * L.color * (b / (1.0 + b * ${f(1 / k.sun)}));
      }
    }
    #ifdef ACCRA_LL
    vec3 rtLamps(vec3 gp, vec3 gv, vec3 gn) {
      vec3 s = vec3(0.0), up = llHead[1].xyz;
      int n = int(llHead[2].z + 0.5);
      for (int i = 0; i < 4; i++) {
        if (i >= n) break;
        vec4 A = llR[i * 3], B = llR[i * 3 + 1], C = llR[i * 3 + 2];
        vec3 v = A.xyz - gp;
        float al = -dot(v, B.xyz);
        if (al <= 0.3) continue;
        float ia = 1.0 / al, d2 = dot(v, v), u = -dot(v, up) * ia, e = (u + C.w) * A.w;
        float w = sqrt(max(d2 * ia * ia - 1.0 - u * u, 0.0)) * B.w;
        if (w >= 4.0 || e > 9.0) continue;
        // (the low beam's shape, as src/render/lights/glsl.ts; above its cut-off a twelfth of its peak, thinning out;
        // to its sides, past the cone the road's light is cut to, the spill a reflector throws, a tenth)
        float h = (1.0 - smoothstep(0.55, 1.0, w)) * (0.45 + 0.55 * exp(-4.0 * w * w));
        h = max(h, 0.1 * (1.0 - smoothstep(1.0, 4.0, w)));
        float t = e > 0.0 ? max(exp(-40.0 * e * e), 0.08 * (1.0 - smoothstep(2.0, 9.0, e))) : 0.08 + 0.92 * exp(-10.0 * e * e);
        s += C.rgb * (h * t * rtLobe(v * inversesqrt(d2), gv, gn) / d2);
      }
      // (an eye at night is drawn to the least of it: Kobina, 26 Dec 2026, "those things are high viz. even a small amount of
      // light makes them visible". A square root under the cap, so a hundredth of the light still gives a tenth of it)
      float b = max(s.r, max(s.g, s.b));
      return s * (${f(k.most)} / sqrt(max(b * (b + ${f(k.ref)}), 1e-8)));
    }
    #endif`;
  // (the sun and the scene's own lights through the first; the local lights after them (lights_fragment_end) as they are)
  const add = `#ifdef ACCRA_LL
    if (llHead[2].z > 0.5 && rtFilm.r + rtFilm.g + rtFilm.b > 0.0) reflectedLight.directDiffuse += rtFilm * rtLamps(geometryPosition, geometryViewDir, geometryNormal);
    #endif`;
  sh.fragmentShader = sh.fragmentShader
    .replace('#include <common>', `#include <common>\n${RETRO_PARS}`)
    .replace('#include <lights_physical_pars_fragment>', `#include <lights_physical_pars_fragment>\n${fns}`)
    .replace('#include <lights_fragment_begin>', `#undef RE_Direct\n#define RE_Direct RE_Direct_Retro\n#include <lights_fragment_begin>\n#undef RE_Direct\n#define RE_Direct RE_Direct_Physical\n${add}`);
}
