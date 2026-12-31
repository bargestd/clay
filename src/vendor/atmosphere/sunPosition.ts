/**
 * Where the sun is. **The single source of truth** — nothing else may derive a
 * sun direction.
 *
 * This is the same rule `getTerrainHeight` lives under, for the same reason. At
 * the time of writing the editor had *two* copies of a `sunDirection(t)` helper,
 * in `modules/lighting/LightingModule.tsx` and `viewport/PostFX.tsx`, and they
 * had already drifted: one defaulted `t` to 0.35 and the other to 0.32, so the
 * god-ray pass lit shafts from a sun a few degrees away from the one casting the
 * shadows. Every consumer — sky dome, directional light, all three cloud
 * renderers, water glint, god rays — calls in here.
 *
 * Engine-free by design: a plain `[x, y, z]` tuple, no `three` import, so the
 * maths is unit-testable in Node and usable from a worker.
 *
 * ## The model
 *
 * The sun rides a great circle inclined from the zenith by `tilt`, which stands
 * in for latitude and season at once. It is chosen over a real ephemeris because
 * it gives an author two properties a real one does not:
 *
 *   • peak elevation is exactly `PI/2 - tilt`, and
 *   • sunrise sits at `timeOfDay = 0.25` and sunset at `0.75`, whatever `tilt`
 *     is.
 *
 * So the two sliders stay independent — changing the season does not silently
 * move dawn out from under a mission that was lit for it.
 */

export type Vec3 = readonly [x: number, y: number, z: number];

/** Radians of hour angle per unit `timeOfDay`. */
const FULL_TURN = Math.PI * 2;

/** Wrap into `[0, 1)` so a slider that runs off either end keeps going. */
export const wrapTimeOfDay = (t: number): number => {
  if (!Number.isFinite(t)) return 0.5;
  const wrapped = t % 1;
  return wrapped < 0 ? wrapped + 1 : wrapped;
};

/**
 * Hour angle in radians: 0 at solar noon, negative before it, `±PI` at midnight.
 */
export const hourAngle = (timeOfDay: number): number => (wrapTimeOfDay(timeOfDay) - 0.5) * FULL_TURN;

/**
 * Sun elevation above the horizon, radians, in `[-(PI/2 - tilt), PI/2 - tilt]`.
 *
 * Available without building the direction vector because the fades that depend
 * on it — star opacity, ambient scaling, the night/day cloud tint — are needed
 * far more often than the vector is.
 */
export const sunElevation = (timeOfDay: number, tilt: number): number =>
  Math.asin(Math.max(-1, Math.min(1, Math.cos(tilt) * Math.cos(hourAngle(timeOfDay)))));

/**
 * Unit vector **toward** the sun, in world space (+Y up, +X east, -Z north).
 *
 * Unit length by construction rather than by a normalise call: the two
 * components are `sin h` and `cos h` scaled across a unit basis, so
 * `sin²h + cos²tilt·cos²h + sin²tilt·cos²h` collapses to 1 exactly.
 */
export function sunDirection(timeOfDay: number, tilt = 0.4, azimuth = 0): Vec3 {
  const h = hourAngle(timeOfDay);
  const sinH = Math.sin(h);
  const cosH = Math.cos(h);
  const cosT = Math.cos(tilt);
  const sinT = Math.sin(tilt);

  // In the un-rotated frame the sun rises due east (+X) and the arc leans north.
  const x = -sinH;
  const y = cosT * cosH;
  const z = -sinT * cosH;

  if (azimuth === 0) return [x, y, z];

  // Right-handed rotation about +Y; leaves `y` alone, which keeps the elevation
  // guarantee above true for any azimuth.
  const cosA = Math.cos(azimuth);
  const sinA = Math.sin(azimuth);
  return [x * cosA + z * sinA, y, -x * sinA + z * cosA];
}

/**
 * Unit vector toward the moon — the anti-sun, which is the full-moon geometry.
 *
 * Deliberately not a second independent body. A moon on its own orbit is a
 * fourth slider nobody asked for, and the anti-sun has the property that
 * actually matters for a night sky: it is always up when the sun is down.
 */
export const moonDirection = (timeOfDay: number, tilt = 0.4, azimuth = 0): Vec3 => {
  const [x, y, z] = sunDirection(timeOfDay, tilt, azimuth);
  return [-x, -y, -z];
};

/** Smooth 0→1 ramp across `[edge0, edge1]`, clamped. */
export const smoothstep = (edge0: number, edge1: number, x: number): number => {
  if (edge0 === edge1) return x < edge0 ? 0 : 1;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
};

/**
 * How much daylight there is, 0..1, from the sun's height rather than the clock.
 *
 * The band is the real one: the sun's disc is ~0.0047 rad across and civil
 * twilight runs to -6° (-0.105 rad), so the world is still usefully lit a little
 * below the geometric horizon. Ramping across `[-0.11, 0.14]` puts the halfway
 * point just above sunrise, which is where a scene stops reading as night.
 */
export const daylightFactor = (elevation: number): number => smoothstep(-0.11, 0.14, Math.sin(elevation));

/** The complement — what stars and moonlight scale by. */
export const nightFactor = (elevation: number): number => 1 - daylightFactor(elevation);

/**
 * Relative optical air mass at a given elevation (Kasten–Young 1989).
 *
 * 1 at the zenith, ~38 at the horizon. This is the whole reason sunsets are red:
 * the same Beer-Lambert extinction over 38× the path length strips the blue end
 * long before the red. `skyModel.ts` is its only caller, but it lives here
 * because it is a fact about where the sun is, not about how sky is coloured.
 *
 * **Held flat below the horizon.** The empirical fit is only defined for a sun
 * that is up: its `(h + 6.07995)^-1.6364` term turns over a few degrees below
 * zero and sends the result *back down* toward 0.4, so a naive clamp on the
 * input produces a sky that brightens as the sun sets. Saturating at the horizon
 * value keeps the function monotonic, and nothing is lost — the twilight fade
 * belongs to `daylightFactor`, which is a smooth ramp built for exactly that,
 * not to an extinction term extrapolated outside its domain.
 */
export function airMass(elevation: number): number {
  const above = Math.max(elevation, 0);
  const degrees = (above * 180) / Math.PI;
  return 1 / (Math.sin(above) + 0.50572 * Math.pow(degrees + 6.07995, -1.6364));
}

/** `timeOfDay` → wall clock, for the panel readout. */
export const clockFromTimeOfDay = (timeOfDay: number): { hours: number; minutes: number } => {
  const total = Math.round(wrapTimeOfDay(timeOfDay) * 24 * 60);
  return { hours: Math.floor(total / 60) % 24, minutes: total % 60 };
};

/** `"06:30"`. */
export const formatClock = (timeOfDay: number): string => {
  const { hours, minutes } = clockFromTimeOfDay(timeOfDay);
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`;
};

/** Wall clock → `timeOfDay`. */
export const timeOfDayFromClock = (hours: number, minutes = 0): number =>
  wrapTimeOfDay((hours + minutes / 60) / 24);
