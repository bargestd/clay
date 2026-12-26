// A local light's record (wasm/accra-lights REC: keep in step) and the colours of real lamps. World space, three's axes
// (x east, y up, z south). Intensity in candela (a point light's lumens / 4 pi); the system scales it to the scene.

export const REC = 20;
export const F_NIGHT = 1;
export const F_HEADLAMP = 2;
export const F_SIGNAL = 4;
/** its lens glows seen from the side too (a street lamp's: the coronas) */
export const F_SIDE_GLOW = 8;
/** no glow drawn at the lamp (a light placed in the editor with its glow turned off: the coronas) */
export const F_NO_GLOW = 16;
/** a vehicle's tail lamps: a head lamp behind stops at them (wasm/accra-lights stop_beams) */
export const F_TAIL = 32;

/** a colour temperature (K) as linear rgb of luminance 1 (Tanner Helland's fit of the Planckian locus, in sRGB, then
 *  linearised): 1,900 K sodium, 2,700 K a warm bulb, 3,200 K halogen, 4,000 K street LEDs, 5,500 K to 6,500 K cool LEDs */
export function kelvin(k: number, out: number[] = [0, 0, 0]): number[] {
  const t = Math.min(40000, Math.max(1000, k)) / 100;
  const r = t <= 66 ? 255 : 329.698727446 * Math.pow(t - 60, -0.1332047592);
  const g = t <= 66 ? 99.4708025861 * Math.log(t) - 161.1195681661 : 288.1221695283 * Math.pow(t - 60, -0.0755148492);
  const b = t >= 66 ? 255 : t <= 19 ? 0 : 138.5177312231 * Math.log(t - 10) - 305.0447927307;
  const lin = (v: number) => { const c = Math.min(255, Math.max(0, v)) / 255; return c <= 0.04045 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4); };
  out[0] = lin(r); out[1] = lin(g); out[2] = lin(b);
  const y = 0.2126 * out[0] + 0.7152 * out[1] + 0.0722 * out[2];
  out[0] /= y; out[1] /= y; out[2] /= y;
  return out;
}

/** a high-pressure sodium lamp: not a black body (its light is a broad band round 589 nm), warmer and more orange than
 *  its nominal 2,000 K; linear, luminance 1 */
export const SODIUM = [1.85, 0.86, 0.19];
/** a signal's lenses (LED): red 625 nm, amber 595 nm, green 505 nm (the blue-green of LED signals); luminance 1 */
export const SIGNAL_RGB = { red: [4.2, 0.12, 0.02], amber: [2.1, 0.78, 0.02], green: [0.05, 1.12, 0.95] } as const;
// (tail and brake lamps' red: wasm/accra-lights/src/lamps.rs TAIL_RGB, which writes their records)

/** a light record's fields, for writing one */
export interface LightSpec {
  x: number; y: number; z: number;
  /** m: nothing beyond it */
  range: number;
  /** the way it shines (unit; omitted: all round) */
  dir?: [number, number, number];
  /** a spot's cone: the half angles (degrees) where it starts to fade and where it is gone */
  inner?: number; outer?: number;
  /** linear colour of luminance 1, and candela */
  rgb: readonly number[]; cd: number;
  /** the source's radius (m): softens the light right at the lamp */
  radius?: number;
  flags?: number;
  /** how far from the camera it is used at most (m; 0 the preset's radius) */
  far?: number;
  /** how far above it a floor stops its light (m; 0: nothing does) */
  under?: number;
}

/** writes a light's record at `o` */
export function writeLight(out: Float32Array, o: number, s: LightSpec): void {
  const d = s.dir ?? [0, 0, 0];
  const rad = Math.PI / 180;
  out[o] = s.x; out[o + 1] = s.y; out[o + 2] = s.z; out[o + 3] = s.range;
  out[o + 4] = d[0]; out[o + 5] = d[1]; out[o + 6] = d[2];
  out[o + 7] = s.dir ? Math.cos((s.outer ?? 60) * rad) : -2;
  out[o + 8] = s.rgb[0] * s.cd; out[o + 9] = s.rgb[1] * s.cd; out[o + 10] = s.rgb[2] * s.cd;
  out[o + 11] = s.dir ? Math.cos(Math.min(s.inner ?? 30, (s.outer ?? 60) - 0.5) * rad) : 1;
  out[o + 12] = s.radius ?? 0.1; out[o + 13] = 0; out[o + 14] = s.flags ?? 0; out[o + 15] = s.far ?? 0;
  out[o + 16] = s.under ?? 0; out[o + 17] = 0; out[o + 18] = 0; out[o + 19] = 0;
}
