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
/** already in the baked light of a surface that has one (its shader says LL_BAKED: a station's own floors and walls): lights everything else */
export const F_BAKED = 1 << 17;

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
// (the street lamps', bars' and signals' records are written in the module: wasm/accra-lights street.rs)
