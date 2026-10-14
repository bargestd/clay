/**
 * The time-of-day axis as a CONTINUOUS function, not nine loose points.
 *
 * A time preset is more than an hour: night carries star intensity, blue hour
 * a violet zenith tint and a raised stop, golden hour extra haze and mie. The
 * dropdown applied all of that; the Time-of-Day slider wrote `sun.timeOfDay`
 * alone and left the rest behind — drag from Night to noon and the stars kept
 * shining at starIntensity 1 under an 11 o'clock sun, with the exposure and
 * tint still Night's. That staleness is exactly what "the sky settings are
 * fragmented" feels like from the outside.
 *
 * This module makes the axis answer at every t: piecewise-linear interpolation
 * between adjacent presets around the 24-hour cycle (dusk wraps to night), of
 * every field either neighbour patches. A field one neighbour leaves alone
 * interpolates toward the UNDERLYING value — base-plus-weather, passed in by
 * the caller — because absence in a preset means "no opinion", and no opinion
 * resolves to whatever the other axes say.
 *
 * The load-bearing property, proved in `timeAxis.test.ts`: at a preset's own
 * `timeOfDay`, `buildAtmosphereAt` is deep-equal to `buildAtmosphere` with
 * that preset's id, for every weather. The slider lands on the dropdown's
 * exact atmospheres at the stops and never invents a tenth author between
 * them — it only refuses to jump.
 */
import {
  BASE_ATMOSPHERE,
  DEFAULT_WEATHER_PRESET,
  TIME_PRESETS,
  WEATHER_PRESETS_BY_ID,
  buildAtmosphere,
} from './presets';
import { cloneAtmosphere, type AtmosphereSpec, type SkySpec, type SunSpec } from './spec';

/** The presets in clock order — the graduation marks of the axis. */
export const TIME_STOPS: readonly (typeof TIME_PRESETS)[number][] = [...TIME_PRESETS].sort(
  (a, b) => a.timeOfDay - b.timeOfDay,
);

/**
 * t folded into [0, 1). The clock is cyclic; 1.2 is 04:48, not an error.
 * Identity for in-range values — `((t % 1) + 1) % 1` costs a ulp on numbers
 * that were already in range, and a ulp is enough to break the deep-equal
 * agreement with the discrete presets at their own stops.
 */
const wrap = (t: number): number => (t >= 0 && t < 1 ? t : ((t % 1) + 1) % 1);

const lerp = (a: number, b: number, u: number): number => a + (b - a) * u;

/**
 * Hex tints interpolate per channel in sRGB. These are art-direction
 * multipliers a few percent from white, not radiometric quantities — the
 * difference between sRGB and linear interpolation over that distance is
 * invisible, and staying in hex keeps the result exactly representable, which
 * is what the deep-equal-at-stops property needs.
 */
const lerpHex = (a: string, b: string, u: number): string => {
  if (u <= 0) return a;
  if (u >= 1) return b;
  const av = parseInt(a.slice(1), 16);
  const bv = parseInt(b.slice(1), 16);
  let out = '#';
  for (const shift of [16, 8, 0]) {
    const channel = Math.round(lerp((av >> shift) & 0xff, (bv >> shift) & 0xff, u));
    out += channel.toString(16).padStart(2, '0');
  }
  return out;
};

const lerpField = (a: unknown, b: unknown, u: number): unknown => {
  if (typeof a === 'number' && typeof b === 'number') return lerp(a, b, u);
  if (typeof a === 'string' && typeof b === 'string' && a.startsWith('#') && b.startsWith('#')) {
    return lerpHex(a, b, u);
  }
  // Mixed or non-interpolable: snap at the halfway point rather than invent.
  return u < 0.5 ? a : b;
};

/**
 * Interpolate the sparse patches of two neighbouring stops over `under`, the
 * per-field values that show through where a patch is silent.
 */
function lerpPatch<T extends object>(
  a: Partial<T> | undefined,
  b: Partial<T> | undefined,
  under: T,
  u: number,
): Partial<T> {
  const out: Record<string, unknown> = {};
  const keys = new Set([...Object.keys(a ?? {}), ...Object.keys(b ?? {})]);
  for (const key of keys) {
    const underValue = (under as Record<string, unknown>)[key];
    const av = a && key in a ? (a as Record<string, unknown>)[key] : underValue;
    const bv = b && key in b ? (b as Record<string, unknown>)[key] : underValue;
    out[key] = lerpField(av, bv, u);
  }
  return out as Partial<T>;
}

export interface TimeAxisPatch {
  readonly timeOfDay: number;
  readonly sun: Partial<SunSpec>;
  readonly sky: Partial<SkySpec>;
}

/**
 * The axis's opinion at hour `t`: what a time preset authored exactly at `t`
 * would say. `underSun`/`underSky` are what shows through where the
 * neighbouring presets are silent — for the sky that is base-plus-weather
 * (time wins over weather), for the sun the base alone is enough (weather wins
 * over time, so anything weather also sets is overwritten downstream anyway).
 */
export function timeAxisAt(t: number, underSun: SunSpec, underSky: SkySpec): TimeAxisPatch {
  const hour = wrap(t);
  const last = TIME_STOPS[TIME_STOPS.length - 1];

  let a = last;
  let b = TIME_STOPS[0];
  let span = 1 - last.timeOfDay + TIME_STOPS[0].timeOfDay;
  let into = hour >= last.timeOfDay ? hour - last.timeOfDay : hour + 1 - last.timeOfDay;
  for (let i = 0; i < TIME_STOPS.length - 1; i++) {
    if (hour >= TIME_STOPS[i].timeOfDay && hour < TIME_STOPS[i + 1].timeOfDay) {
      a = TIME_STOPS[i];
      b = TIME_STOPS[i + 1];
      span = b.timeOfDay - a.timeOfDay;
      into = hour - a.timeOfDay;
      break;
    }
  }
  const u = span > 0 ? into / span : 0;

  return {
    timeOfDay: hour,
    sun: lerpPatch(a.sun, b.sun, underSun, u),
    sky: lerpPatch(a.sky, b.sky, underSky, u),
  };
}

/**
 * `buildAtmosphere`, with the time axis evaluated at a continuous hour instead
 * of a named stop — the same composition, in the same documented order
 * (weather wins for `sun`, time wins for `sky`), so the two agree exactly
 * wherever they can both answer.
 */
export function buildAtmosphereAt(
  weatherId: string = DEFAULT_WEATHER_PRESET,
  t: number = TIME_STOPS[0].timeOfDay,
  overrides?: Partial<AtmosphereSpec>,
): AtmosphereSpec {
  const weather =
    WEATHER_PRESETS_BY_ID.get(weatherId) ?? WEATHER_PRESETS_BY_ID.get(DEFAULT_WEATHER_PRESET)!;
  const base = cloneAtmosphere(BASE_ATMOSPHERE);
  const axis = timeAxisAt(t, base.sun, { ...base.sky, ...weather.sky });

  return {
    sun: { ...base.sun, ...axis.sun, ...weather.sun, timeOfDay: axis.timeOfDay, ...overrides?.sun },
    sky: { ...base.sky, ...weather.sky, ...axis.sky, ...overrides?.sky },
    clouds: {
      ...base.clouds,
      ...overrides?.clouds,
      low: { ...base.clouds.low, ...weather.low, ...overrides?.clouds?.low },
      high: { ...base.clouds.high, ...weather.high, ...overrides?.clouds?.high },
    },
    weather: { ...base.weather, ...weather.weather, ...overrides?.weather },
  };
}

export interface NearestTimeStop {
  readonly id: string;
  readonly label: string;
  readonly timeOfDay: number;
  /** Cyclic distance in day fractions — 23:50 is ten minutes from midnight. */
  readonly distance: number;
}

/** The named stop closest to `t`, for display and snap decisions. */
export function nearestTimeStop(t: number): NearestTimeStop {
  const hour = wrap(t);
  let best = TIME_STOPS[0];
  let bestDistance = Infinity;
  for (const stop of TIME_STOPS) {
    const raw = Math.abs(hour - stop.timeOfDay);
    const distance = Math.min(raw, 1 - raw);
    if (distance < bestDistance) {
      best = stop;
      bestDistance = distance;
    }
  }
  return { id: best.id, label: best.label, timeOfDay: best.timeOfDay, distance: bestDistance };
}

/**
 * Re-exported so a caller of `buildAtmosphereAt` can prove the agreement
 * property in its own tests without a second import path.
 */
export { buildAtmosphere };
