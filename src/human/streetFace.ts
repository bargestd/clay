// The street's face (ADR-0010, "The street"; PLAN.md Phase 6): what a street person's face does, at the street's
// price. Not the 74 shapes' lists the editor reads: three dense channels a vertex, made once per character at its bake
// from the carry (expr.rs), and a vertex chunk that weighs them by time and the person's seed alone:
// - blink, left and right (eyeBlinkLeft, eyeBlinkRight): one blink in each 5 s slot, as idle life's (expressions.ts
//   blinkAt), the same numbers here, in GLSL and in Rust (lowbias32);
// - talk (the 'aa' viseme's shapes): in about half of 4 s phrases, syllables of 0.2 s, each opening the mouth by a
//   seeded amount.
// Each is gated by distance (Quality: faceBlinkRadius, faceTalkRadius; src/human/quality.ts) and by a define, so a
// preset without it compiles none of it. The normals are left as baked: at the street's distances a lid's or a lip's
// shading change is under a pixel.
import type { ExprCarry, Topology } from './protocol';
import { blinkAt, hash32 } from './expressions';

export type StreetChannel = 'blinkLeft' | 'blinkRight' | 'talk';
export const STREET_CHANNELS: readonly StreetChannel[] = ['blinkLeft', 'blinkRight', 'talk'];

/** each channel's shapes and weights: the blinks' own shape; talk, the 'aa' viseme (the manifest's) */
export function channelShapes(info: Topology['expressions']): Record<StreetChannel, Record<string, number>> {
  return { blinkLeft: { eyeBlinkLeft: 1 }, blinkRight: { eyeBlinkRight: 1 }, talk: info.visemes.aa ?? { jawOpen: 0.5 } };
}

/** the three channels' moves, 9 floats a render vertex (blinkLeft xyz, blinkRight xyz, talk xyz), from the carry */
export function streetChannels(carry: ExprCarry, info: Topology['expressions']): Float32Array {
  const n = carry.offsets.length / 2, out = new Float32Array(9 * n);
  const defs = channelShapes(info), k = STREET_CHANNELS.map((c) => new Float32Array(info.shapes.length));
  STREET_CHANNELS.forEach((c, j) => { for (const [name, w] of Object.entries(defs[c])) { const i = info.shapes.findIndex((s) => s.name === name); if (i >= 0) k[j][i] = w; } });
  const e = carry.entries;
  for (let v = 0; v < n; v++) {
    const e0 = carry.offsets[2 * v], en = carry.offsets[2 * v + 1];
    for (let q = e0; q < e0 + en; q++) {
      const s = e[8 * q + 3];
      for (let j = 0; j < 3; j++) {
        const w = k[j][s];
        if (!w) continue;
        out[9 * v + 3 * j] += w * e[8 * q];
        out[9 * v + 3 * j + 1] += w * e[8 * q + 1];
        out[9 * v + 3 * j + 2] += w * e[8 * q + 2];
      }
    }
  }
  return out;
}

// ---- the timing, in TS (for tests and the CPU's own use) and in GLSL (the same numbers)
const unit = (x: number) => hash32(x) / 4294967296;
/** the street's blink: idle life's own */
export const streetBlink = blinkAt;
export const TALK_PHRASE = 4, TALK_SYLLABLE = 0.2;
/** the mouth's opening (0..1) at `t` seconds for a seed: talking in about half the phrases, eased in and out */
export function streetTalk(t: number, seed: number): number {
  const p = Math.floor(t / TALK_PHRASE);
  if (unit((seed ^ 0x51ed270b ^ Math.imul(p, 0x85ebca6b)) >>> 0) > 0.5) return 0;
  const u = t - p * TALK_PHRASE;
  const env = smooth(0, 0.3, u) * smooth(TALK_PHRASE, TALK_PHRASE - 0.5, u);
  const s = Math.floor(t / TALK_SYLLABLE), f = t / TALK_SYLLABLE - s;
  const a = 0.35 + 0.65 * unit((seed ^ Math.imul(s, 0x27d4eb2d)) >>> 0);
  return env * a * Math.sin(Math.PI * f);
}
function smooth(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}

/** the vertex chunk's declarations: the channels, the time, the person's seed (an instance attribute where the
 *  people are instanced, else a uniform), the radii; with CHM_FACE_BLINK and/or CHM_FACE_TALK defined */
export const STREET_FACE_PARS = /* glsl */ `
#if defined(CHM_FACE_BLINK) || defined(CHM_FACE_TALK)
uniform float uFaceTime;
uniform float uFaceBlinkR;
uniform float uFaceTalkR;
#ifdef USE_INSTANCING
attribute float aFaceSeed;
#else
uniform float aFaceSeed;
#endif
uint chmHash(uint x) {
	x ^= x >> 16u; x *= 0x7feb352du; x ^= x >> 15u; x *= 0x846ca68bu; x ^= x >> 16u;
	return x;
}
float chmUnit(uint x) { return float(chmHash(x)) / 4294967296.0; }
#endif
#ifdef CHM_FACE_BLINK
attribute vec3 aBlinkL;
attribute vec3 aBlinkR;
float chmBlinkProfile(float u) {
	if (u < 0.0 || u > 0.26) return 0.0;
	if (u < 0.08) return smoothstep(0.0, 1.0, u / 0.08);
	if (u < 0.12) return 1.0;
	return smoothstep(0.0, 1.0, 1.0 - (u - 0.12) / 0.14);
}
float chmBlink(float t, uint seed) {
	int k = int(floor(t / 5.0));
	float w = 0.0;
	for (int i = 0; i < 2; i++) {
		int j = k - 1 + i;
		float at = float(j) * 5.0 + chmUnit(seed ^ (uint(j) * 0x9e3779b9u)) * 4.5;
		w = max(w, chmBlinkProfile(t - at));
	}
	return w;
}
#endif
#ifdef CHM_FACE_TALK
attribute vec3 aTalk;
float chmTalk(float t, uint seed) {
	float p = floor(t / ${TALK_PHRASE.toFixed(1)});
	if (chmUnit(seed ^ 0x51ed270bu ^ (uint(int(p)) * 0x85ebca6bu)) > 0.5) return 0.0;
	float u = t - p * ${TALK_PHRASE.toFixed(1)};
	float env = smoothstep(0.0, 0.3, u) * (1.0 - smoothstep(${(TALK_PHRASE - 0.5).toFixed(1)}, ${TALK_PHRASE.toFixed(1)}, u));
	float s = floor(t / ${TALK_SYLLABLE.toFixed(2)});
	float f = t / ${TALK_SYLLABLE.toFixed(2)} - s;
	float a = 0.35 + 0.65 * chmUnit(seed ^ (uint(int(s)) * 0x27d4eb2du));
	return env * a * sin(3.14159265 * f);
}
#endif
`;

/** after `#include <begin_vertex>`: the channels weighed, within their radii of the camera */
export const STREET_FACE_POSITION = /* glsl */ `
#if defined(CHM_FACE_BLINK) || defined(CHM_FACE_TALK)
	{
		#ifdef USE_INSTANCING
		vec3 chmAt = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
		#else
		vec3 chmAt = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
		#endif
		float chmD = distance(chmAt, cameraPosition);
		uint chmSeed = uint(aFaceSeed);
		#ifdef CHM_FACE_BLINK
		if (chmD < uFaceBlinkR) {
			float b = chmBlink(uFaceTime, chmSeed);
			transformed += b * (aBlinkL + aBlinkR);
		}
		#endif
		#ifdef CHM_FACE_TALK
		if (chmD < uFaceTalkR) transformed += chmTalk(uFaceTime, chmSeed) * aTalk;
		#endif
	}
#endif
`;
