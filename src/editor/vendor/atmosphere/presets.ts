/**
 * The preset library — the named skies an author picks from, in both apps.
 *
 * ## Two axes, not one
 *
 * Weather and time of day are **independent**, and the library is split along
 * that line. "Storm" is a statement about cloud and rain; "golden hour" is a
 * statement about where the sun is. Folding them into one list means either
 * eight presets or forty-eight, and the forty-eight drift apart the first time
 * anyone retunes the fog. So a preset here is an *overlay* — a partial patch on
 * a base spec — and `buildAtmosphere('storm', 'goldenHour')` composes them.
 *
 * Overlays are also why adding a field to `AtmosphereSpec` does not mean editing
 * every preset: a new field lands in `BASE_ATMOSPHERE` once and each preset
 * overrides it only if it has an opinion.
 *
 * `fogDensity` values are authored against the reference world span and are
 * scaled per-world downstream — see the editor's `modules/weather/fogDensity.ts`.
 * The magnitudes here deliberately match the ones that file was tuned against.
 */

import { cloneAtmosphere } from './spec';
import type { AtmosphereSpec, CloudLayerSpec, SkySpec, SunSpec, WeatherSpec } from './spec';

/** Fair-weather cumulus: the deck you fly through. */
const BASE_LOW_CLOUD: CloudLayerSpec = {
  enabled: true,
  coverage: 0.42,
  density: 0.9,
  altitude: 1800,
  thickness: 900,
  stratiform: 0.15,
  detail: 0.6,
  featureSize: 2400,
  windSpeed: 9,
  windDirection: 0.6,
  windSkew: 1300,
  evolutionSpeed: 24,
  absorption: 1,
  scatter: 1,
  silverLining: 1.2,
  silverSpread: 0.72,
  powder: 0.5,
  ambientTint: '#b8c9e0',
  baseTint: '#ffffff',
  // Near-white: cloud is bright because droplets redirect light rather than
  // absorb it. The docs' own default is 0.9.
  scatteringAlbedo: 1,
  horizonCoverage: 0.45,
  horizonMeltStart: 0.55,
  horizonMeltEnd: 0.95,
  // A cumulus has a soft wispy base and a hard cauliflower crown.
  erosionBase: 1.4,
  erosionPeak: 0.8,
  erosionShape: 0.25,
  baseStrength: 0.9,
  edgeSoftness: 0.08,
  baseShadow: 0.45,
  baseShadowHeight: 0.12,
  multipleScattering: 1.1,
  // Linear (0.18, 0.17, 0.15) as the docs give it, in sRGB hex.
  groundBounceTint: '#7d7a73',
  groundBounce: 0.5,
};

/** Thin high cirrus. Same maths, thinner and faster. */
const BASE_HIGH_CLOUD: CloudLayerSpec = {
  enabled: true,
  coverage: 0.3,
  density: 0.22,
  altitude: 7600,
  thickness: 520,
  stratiform: 0.85,
  detail: 0.35,
  featureSize: 5200,
  windSpeed: 22,
  windDirection: 0.75,
  windSkew: 1300,
  evolutionSpeed: 24,
  absorption: 0.5,
  scatter: 1.2,
  silverLining: 1.6,
  silverSpread: 0.8,
  powder: 0.2,
  ambientTint: '#c8d6e8',
  baseTint: '#ffffff',
  scatteringAlbedo: 1,
  horizonCoverage: 0.6,
  horizonMeltStart: 0.6,
  horizonMeltEnd: 1.0,
  // Cirrus is ice, torn rather than billowed, and evenly so.
  erosionBase: 1.1,
  erosionPeak: 1.1,
  erosionShape: 0.8,
  baseStrength: 0.9,
  edgeSoftness: 0.2,
  baseShadow: 0.1,
  baseShadowHeight: 0.2,
  multipleScattering: 1.1,
  groundBounceTint: '#7d7a73',
  groundBounce: 0.15,
};

/**
 * The sun intensity that means "ordinary daylight" in this spec.
 *
 * `sun.intensity` is a **three.js `DirectionalLight` intensity** — it is handed
 * to the light rig very nearly as-is (`LightingModule.tsx` sets
 * `l.intensity = palette.sunIntensity`), and the spec's declared range is
 * `[0, 6]`. So it is not a normalised 0..1 dial and it is not a physical
 * irradiance; it is "how bright is the key light", nominally this.
 *
 * Exported because a consumer that wants the author's sun as a **relative**
 * quantity — "how much brighter or dimmer than usual is this scene" — has to
 * divide by something, and inventing a second nominal is how the two numbers
 * drift. `src/atmosphere/oceanLight.ts` is the consumer that needs it, and the
 * comment there records what using the raw value cost.
 */
export const NOMINAL_SUN_INTENSITY = 3.6;

const BASE_SUN: SunSpec = {
  timeOfDay: 0.36,
  azimuth: 0,
  tilt: 0.4,
  intensity: NOMINAL_SUN_INTENSITY,
  ambient: 1,
  colorPreservation: 0.62,
};

const BASE_SKY: SkySpec = {
  /* Nothing overridden: the default look is the default sky, as authored. */
  overrides: {},
  /*
   * The volumetric sky is the sky now.
   *
   * It marches the atmosphere LUTs, the cloud deck, god rays and a night sky
   * into one composite — there is no seam in it for a separate cloud renderer,
   * which is why selecting it stands the cloud technique down. `gradient` stays
   * available and is still what the game draws until it is wired; it is the
   * fallback, not the default.
   *
   * Flipping this is the point of the port rather than a preference: a renderer
   * nobody selects is a renderer nobody has looked at, and every defect found in
   * it so far was found by looking.
   */
  renderer: 'volumetric',
  // The fair-weather look the rig was pinned to before this was authorable.
  look: 'partlyCloudy',
  turbidity: 2.6,
  rayleigh: 1,
  mie: 1,
  mieDirectionality: 0.78,
  exposure: 1.1,
  zenithTint: '#ffffff',
  horizonTint: '#ffffff',
  groundTint: '#6b6659',
  saturation: 1,
  starIntensity: 1,
  moonIntensity: 1,
  moonPhase: 0.62,
};

const BASE_WEATHER: WeatherSpec = {
  fogDensity: 0.0008,
  fogColor: '#aecbe6',
  fogHeightFalloff: 0.0016,
  fogHeight: 320,
  precipitation: 'none',
  precipitationRate: 0,
  windSpeed: 6,
  windDirection: 0.6,
  lightning: 0,
  wetness: 0,
};

/** The spec every preset patches. Frozen: presets are exemplars, editors copy. */
export const BASE_ATMOSPHERE: AtmosphereSpec = {
  sun: BASE_SUN,
  sky: BASE_SKY,
  clouds: { renderer: 'volumetric', quality: 'high', low: BASE_LOW_CLOUD, high: BASE_HIGH_CLOUD },
  weather: BASE_WEATHER,
};

// ---------------------------------------------------------------------------
// Weather presets — cloud, fog, precipitation. Say nothing about the sun's time.
// ---------------------------------------------------------------------------

export interface WeatherPresetDef {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly sky?: Partial<SkySpec>;
  readonly sun?: Partial<SunSpec>;
  readonly low?: Partial<CloudLayerSpec>;
  readonly high?: Partial<CloudLayerSpec>;
  readonly weather?: Partial<WeatherSpec>;
}

export const WEATHER_PRESETS: readonly WeatherPresetDef[] = [
  {
    id: 'clear',
    label: 'Clear',
    description: 'Deep blue, barely a cloud. The visibility ceiling.',
    sky: { turbidity: 1.8, exposure: 2.15 },
    // Fair-weather cumulus, well separated, so the horizon barely fills in.
    low: {
      coverage: 0.12, density: 0.75, thickness: 620, horizonCoverage: 0.25,
      erosionBase: 1.5, erosionPeak: 0.6, erosionShape: 0.2, edgeSoftness: 0.05,
    },
    high: { coverage: 0.14, density: 0.16 },
    weather: { fogDensity: 0.0005, fogColor: '#b6d3ec' },
  },
  {
    id: 'fair',
    label: 'Fair',
    description: 'Scattered cumulus over high cirrus. The default sky.',
    sky: { exposure: 2.15 },
  },
  {
    id: 'broken',
    label: 'Broken Cloud',
    description: 'Heaped cumulus with real gaps — the best light for flying.',
    sky: { turbidity: 3.2 },
    low: {
      coverage: 0.66, density: 1.15, thickness: 1250, silverLining: 1.5,
      // Hard crown over a soft base, and gaps that fill in toward the horizon.
      erosionBase: 1.6, erosionPeak: 0.7, erosionShape: 0.3,
      edgeSoftness: 0.07, baseShadow: 0.5, horizonCoverage: 0.55,
    },
    high: { coverage: 0.4 },
    weather: { fogDensity: 0.0013, fogColor: '#a6bccf', windSpeed: 11 },
  },
  {
    id: 'overcast',
    label: 'Overcast',
    description: 'A solid stratus lid. Flat, shadowless, grey.',
    sky: { turbidity: 5.2, saturation: 0.68, exposure: 0.85 },
    sun: { intensity: 1.15, ambient: 1.35, colorPreservation: 0.85 },
    low: {
      coverage: 1,
      density: 1.25,
      altitude: 1150,
      thickness: 1500,
      stratiform: 0.92,
      detail: 0.3,
      featureSize: 5200,
      silverLining: 0.45,
      ambientTint: '#8e9aa8',
      baseTint: '#d7dde4',
      // A lid: eroded evenly, soft-edged, uniformly grey underneath, and total.
      erosionBase: 0.6,
      erosionPeak: 0.6,
      erosionShape: 0.5,
      edgeSoftness: 0.18,
      baseShadow: 0.55,
      horizonCoverage: 1,
      scatteringAlbedo: 1,
    },
    high: { enabled: false, coverage: 0 },
    weather: { fogDensity: 0.0022, fogColor: '#9aa6b0', windSpeed: 9 },
  },
  {
    id: 'storm',
    label: 'Thunderstorm',
    description: 'Towering, near-black bases, hard rain and strikes.',
    sky: { turbidity: 7.5, saturation: 0.6, exposure: 0.62 },
    sun: { intensity: 0.75, ambient: 1.25, colorPreservation: 0.9 },
    low: {
      coverage: 0.96,
      density: 1.85,
      altitude: 850,
      thickness: 3400,
      stratiform: 0.45,
      detail: 0.85,
      featureSize: 3200,
      absorption: 2.4,
      scatter: 0.7,
      silverLining: 0.8,
      powder: 0.75,
      ambientTint: '#4d5460',
      baseTint: '#9aa3ad',
      windSpeed: 26,
      // A storm cell is a hard-edged tower, dark underneath, and the sky is
      // solid to the horizon.
      erosionBase: 2.2,
      erosionPeak: 1.6,
      erosionShape: 0.15,
      baseShadow: 0.9,
      horizonCoverage: 0.85,
      scatteringAlbedo: 0.72,
      groundBounce: 0.15,
    },
    high: { enabled: false, coverage: 0 },
    weather: {
      fogDensity: 0.006,
      fogColor: '#454b52',
      fogHeightFalloff: 0.0009,
      precipitation: 'rain',
      precipitationRate: 0.95,
      windSpeed: 24,
      lightning: 7,
      wetness: 1,
    },
  },
  {
    id: 'rain',
    label: 'Rain',
    description: 'Steady overcast rain, no drama.',
    sky: { turbidity: 6, saturation: 0.72, exposure: 0.78 },
    sun: { intensity: 0.95, ambient: 1.25, colorPreservation: 0.88 },
    low: {
      coverage: 1,
      density: 1.4,
      altitude: 950,
      thickness: 1900,
      stratiform: 0.8,
      absorption: 1.7,
      silverLining: 0.5,
      ambientTint: '#646d78',
      baseTint: '#b9c1c9',
      // Rain cloud is even and sodden: little structure, dark underneath, and
      // total to the horizon.
      erosionBase: 0.9, erosionPeak: 0.9, erosionShape: 0.45,
      edgeSoftness: 0.15, baseShadow: 0.7, horizonCoverage: 0.95,
      scatteringAlbedo: 0.78, groundBounce: 0.2,
    },
    high: { enabled: false, coverage: 0 },
    weather: {
      fogDensity: 0.004,
      fogColor: '#6b727a',
      precipitation: 'rain',
      precipitationRate: 0.6,
      windSpeed: 13,
      wetness: 0.85,
    },
  },
  {
    id: 'snow',
    label: 'Snow',
    description: 'Cold, bright, low contrast — light comes from everywhere.',
    sky: { turbidity: 4.4, saturation: 0.8, exposure: 1 },
    sun: { intensity: 1.2, ambient: 1.5, colorPreservation: 0.92 },
    low: {
      coverage: 0.94,
      density: 1.05,
      altitude: 1050,
      thickness: 1400,
      stratiform: 0.75,
      ambientTint: '#c2ccd6',
      baseTint: '#f2f6fa',
      // Snow light is famously flat — bright everywhere, shadowless, and the
      // ground throws almost all of it back up again.
      erosionBase: 0.8, erosionPeak: 0.8, erosionShape: 0.5,
      edgeSoftness: 0.16, baseShadow: 0.2, horizonCoverage: 0.9,
      scatteringAlbedo: 0.97, groundBounce: 1.4, groundBounceTint: '#e8eef5',
    },
    high: { coverage: 0.2, density: 0.14 },
    weather: {
      fogDensity: 0.0035,
      fogColor: '#d6dde2',
      precipitation: 'snow',
      precipitationRate: 0.55,
      windSpeed: 8,
      wetness: 0.25,
    },
  },
  {
    id: 'fog',
    label: 'Fog',
    description: 'Ground-hugging murk with a bright lid above it.',
    sky: { turbidity: 6.5, saturation: 0.55, exposure: 0.95 },
    sun: { intensity: 1.1, ambient: 1.4, colorPreservation: 0.95 },
    low: {
      coverage: 0.55, density: 0.7, altitude: 1400, stratiform: 0.7,
      edgeSoftness: 0.22, erosionBase: 0.7, erosionPeak: 0.7, erosionShape: 0.6,
      baseShadow: 0.25, horizonCoverage: 1, groundBounce: 0.9,
    },
    high: { coverage: 0.2 },
    weather: {
      fogDensity: 0.012,
      fogColor: '#c2c8cc',
      fogHeightFalloff: 0.006,
      fogHeight: 180,
      windSpeed: 2,
    },
  },
  {
    id: 'hazy',
    label: 'Heat Haze',
    description: 'Thick warm aerosol — a washed, high-turbidity desert sky.',
    sky: { turbidity: 9, mie: 1.6, saturation: 0.85, exposure: 1.05, horizonTint: '#ffe9c8' },
    sun: { colorPreservation: 0.72 },
    low: {
      coverage: 0.2, density: 0.55, altitude: 2600, thickness: 700,
      edgeSoftness: 0.2, erosionBase: 1.0, erosionPeak: 0.9, erosionShape: 0.55,
      baseShadow: 0.3, horizonCoverage: 0.75, scatteringAlbedo: 0.93,
    },
    high: { coverage: 0.35, density: 0.14 },
    weather: { fogDensity: 0.0026, fogColor: '#d8c3a1', windSpeed: 4 },
  },
] as const;

// ---------------------------------------------------------------------------
// Time-of-day presets — where the sun is. Say nothing about cloud or rain.
// ---------------------------------------------------------------------------

export interface TimePresetDef {
  readonly id: string;
  readonly label: string;
  readonly description: string;
  readonly timeOfDay: number;
  readonly sun?: Partial<SunSpec>;
  readonly sky?: Partial<SkySpec>;
}

/**
 * The `timeOfDay` values are not round numbers because they are chosen by *sun
 * elevation*, not by the clock: golden hour is the sun at ~6°, blue hour at
 * ~-5°. At the default `tilt` of 0.4 rad those land here.
 */
export const TIME_PRESETS: readonly TimePresetDef[] = [
  {
    id: 'night',
    label: 'Night',
    description: 'Moonlit. Stars at full, the world navigable but dark.',
    timeOfDay: 0,
    sun: { ambient: 1.15 },
    sky: { starIntensity: 1, moonIntensity: 1.2 },
  },
  {
    id: 'blueHour',
    label: 'Blue Hour',
    description: 'Before the sun clears the horizon — cold, even, no shadows.',
    timeOfDay: 0.226,
    sun: { colorPreservation: 0.8, ambient: 1.2 },
    sky: { starIntensity: 0.35, exposure: 1.25, zenithTint: '#cdd8ff' },
  },
  {
    id: 'sunrise',
    label: 'Sunrise',
    description: 'Disc on the horizon. The longest shadows of the day.',
    timeOfDay: 0.25,
    sun: { colorPreservation: 0.58 },
    sky: { turbidity: 3.4, exposure: 1.2 },
  },
  {
    id: 'morning',
    label: 'Morning',
    description: 'Sun well up, light still raking. The default.',
    timeOfDay: 0.36,
  },
  {
    id: 'midday',
    label: 'Midday',
    description: 'Sun at its peak. Short shadows, neutral light.',
    timeOfDay: 0.5,
    sun: { colorPreservation: 0.7 },
    sky: { exposure: 1.05 },
  },
  {
    id: 'afternoon',
    label: 'Afternoon',
    description: 'Warming, shadows lengthening again.',
    timeOfDay: 0.63,
  },
  {
    id: 'goldenHour',
    label: 'Golden Hour',
    description: 'Sun at ~6°. Everything is orange and the haze glows.',
    timeOfDay: 0.732,
    sun: { colorPreservation: 0.6 },
    sky: { turbidity: 3.8, mie: 1.35, exposure: 1.18 },
  },
  {
    id: 'sunset',
    label: 'Sunset',
    description: 'Disc touching the horizon, deepest reds.',
    timeOfDay: 0.75,
    sun: { colorPreservation: 0.55 },
    sky: { turbidity: 4.2, mie: 1.4, exposure: 1.2 },
  },
  {
    id: 'dusk',
    label: 'Dusk',
    description: 'Sun below the horizon, the sky still lit from underneath.',
    timeOfDay: 0.776,
    sun: { colorPreservation: 0.8, ambient: 1.2 },
    sky: { starIntensity: 0.45, exposure: 1.3, zenithTint: '#b9c4ff' },
  },
] as const;

const byId = <T extends { id: string }>(list: readonly T[]): ReadonlyMap<string, T> =>
  new Map(list.map((item) => [item.id, item]));

export const WEATHER_PRESETS_BY_ID = byId(WEATHER_PRESETS);
export const TIME_PRESETS_BY_ID = byId(TIME_PRESETS);

export const DEFAULT_WEATHER_PRESET = 'fair';
export const DEFAULT_TIME_PRESET = 'morning';

/**
 * Compose a spec from a weather preset, a time-of-day preset, and any extra
 * patch on top. Unknown ids fall back to the defaults rather than throwing — a
 * stale id in a saved project should open, not fail.
 */
export function buildAtmosphere(
  weatherId: string = DEFAULT_WEATHER_PRESET,
  timeId: string = DEFAULT_TIME_PRESET,
  overrides?: Partial<AtmosphereSpec>,
): AtmosphereSpec {
  const weather = WEATHER_PRESETS_BY_ID.get(weatherId) ?? WEATHER_PRESETS_BY_ID.get(DEFAULT_WEATHER_PRESET)!;
  const time = TIME_PRESETS_BY_ID.get(timeId) ?? TIME_PRESETS_BY_ID.get(DEFAULT_TIME_PRESET)!;
  const base = cloneAtmosphere(BASE_ATMOSPHERE);

  /**
   * The two sections resolve conflicts in **opposite orders**, because the two
   * axes own different things:
   *
   *   • `sun` — weather wins. How much light arrives is gated by what is in
   *     front of it, at any hour: an overcast midday is dim and flat, and a
   *     stormy golden hour is a dark sky with a gold band, not a bright one.
   *     Getting this backwards is not hypothetical — time presets used to carry
   *     an `intensity` that overwrote every weather preset's, so `overcast` and
   *     `clear` rendered at exactly the same brightness at noon.
   *   • `sky` — time wins. Exposure, turbidity and the tints are a statement
   *     about the hour, and golden hour has to stay golden under broken cloud.
   *
   * Time presets no longer set `intensity` at all: `skyPalette` already scales
   * it by `daylightFactor(elevation)`, so an extra per-hour multiplier here was
   * double-counting the same fade.
   */
  return {
    sun: { ...base.sun, ...time.sun, ...weather.sun, timeOfDay: time.timeOfDay, ...overrides?.sun },
    sky: { ...base.sky, ...weather.sky, ...time.sky, ...overrides?.sky },
    clouds: {
      ...base.clouds,
      ...overrides?.clouds,
      low: { ...base.clouds.low, ...weather.low, ...overrides?.clouds?.low },
      high: { ...base.clouds.high, ...weather.high, ...overrides?.clouds?.high },
    },
    weather: { ...base.weather, ...weather.weather, ...overrides?.weather },
  };
}

/** What a fresh scene opens on. */
export const defaultAtmosphere = (): AtmosphereSpec => buildAtmosphere();
