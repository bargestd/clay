export const clamp = (x: number, lo: number, hi: number) => (x < lo ? lo : x > hi ? hi : x);
export const saturate = (x: number) => clamp(x, 0, 1);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export function smoothstep(e0: number, e1: number, x: number): number {
  const t = saturate((x - e0) / (e1 - e0));
  return t * t * (3 - 2 * t);
}
/** Piecewise-linear lookup in sorted [x, y] keys, clamped at both ends. */
export function piecewise(keys: ReadonlyArray<readonly [number, number]>, x: number): number {
  if (x <= keys[0][0]) return keys[0][1];
  for (let i = 1; i < keys.length; i++) {
    const [x1, y1] = keys[i];
    if (x <= x1) {
      const [x0, y0] = keys[i - 1];
      const t = (x - x0) / (x1 - x0);
      // Smooth the joints so length and hairline curves have no kinks.
      return mix(y0, y1, t * t * (3 - 2 * t));
    }
  }
  return keys[keys.length - 1][1];
}
