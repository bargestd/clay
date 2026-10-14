/**
 * The atmosphere data model — one spec, read by every renderer in both apps.
 *
 * This file is deliberately **engine-free**: plain numbers, plain strings, no
 * `three` import. It is the same split that lets `src/world-format/index.ts` be
 * imported by the editor and the game alike, and it exists for the same reason.
 * The sky, the lighting rig, all three cloud renderers, the weather field and
 * the serializer read this shape; none of them owns it.
 *
 * Two rules follow from that, and both have bitten this repo before:
 *
 *   • **Every number is finite.** JSON turns `Infinity`/`NaN` into `null`, so an
 *     unbounded value has to be spelled as a real number (or a documented
 *     sentinel), never as an infinity. `validateAtmosphere` is the guard.
 *   • **Ranges live here, next to the field.** The editor's sliders and the
 *     validator read the *same* table, so a panel cannot drift from the schema
 *     it is editing — which is exactly how the old Lighting panel ended up
 *     offering a 0–5 intensity for a light nothing was reading.
 *
 * Angles are radians and colours are `#rrggbb`, everywhere, no exceptions.
 */

/** Which cloud implementation draws the cloudscape. All three read one spec. */
export const CLOUD_RENDERERS = ['billboard', 'hybrid', 'volumetric'] as const;
export type CloudRendererId = (typeof CLOUD_RENDERERS)[number];

/**
 * Which implementation draws the sky itself.
 *
 * A separate axis from `clouds.renderer`, and not a fourth entry in it, because
 * the two techniques divide the frame differently rather than differing in
 * fidelity:
 *
 *  - `gradient` composes a sky from two pieces — `atmosphere/three/Sky.ts`'s
 *    dome for the backdrop, and whichever `CloudRendererId` is selected for the
 *    cloudscape on top of it.
 *  - `volumetric` is `src/sky/`, vendored from `my-sky/`, which marches the
 *    atmosphere LUTs and the cloud deck into **one** composite. There is no
 *    seam in it for a separate cloud renderer to occupy, so selecting it
 *    supersedes `clouds.renderer` rather than combining with it.
 *
 * `clouds.renderer` is still stored and still meaningful — it is what the sky
 * goes back to being drawn with when an author returns to `gradient`, and
 * throwing it away on a flip would lose a choice they made deliberately.
 *
 * Defaults to `gradient`, which is what makes every world authored before this
 * field existed open looking exactly as it did.
 */
export const SKY_RENDERERS = ['gradient', 'volumetric'] as const;
export type SkyRendererId = (typeof SKY_RENDERERS)[number];

/**
 * The authored looks the volumetric sky is built on.
 *
 * `src/sky/` marches roughly twenty-five parameters this spec has no field for —
 * the multiple-scattering terms, the hue preservation, the weather-map profile,
 * the god-ray shaping, the moon's colour and disc. They are not missing by
 * accident: they are what `src/sky/presets.ts` calls DATA, edited by pasting a
 * browser-tweaked state back in rather than by reasoning about the values. So
 * the spec does not try to own them. It names the look they come from, and
 * `skyPresetFromSpec` overwrites only the fields it can drive exactly.
 *
 * Which makes this the single most consequential control the volumetric sky has,
 * and it had none: every world was pinned to `partlyCloudy` by a default in the
 * rig.
 *
 * The ids are **copied** from `src/sky/presets.ts` rather than imported. That
 * package already depends on this one — `hostSun.ts` reads `sunPosition.ts` — and
 * importing back would make a cycle. `skyLook.test.ts` asserts the copy still
 * matches, which is the same arrangement `SPEC_NEUTRAL` has.
 */
export const SKY_LOOKS = [
  'partlyCloudy',
  'stunningSunset',
  'thunderstorm',
  'stormyEvening',
  'moonlitNight',
  'fluffy',
  'hazy',
  'pixar',
] as const;
export type SkyLookId = (typeof SKY_LOOKS)[number];

/** Fidelity tier. Mirrors the game's `EnvironmentDensityPreset` naming. */
export const QUALITY_TIERS = ['low', 'medium', 'high', 'ultra'] as const;
export type QualityTier = (typeof QUALITY_TIERS)[number];

export const PRECIPITATION_KINDS = ['none', 'rain', 'snow', 'hail'] as const;
export type PrecipitationKind = (typeof PRECIPITATION_KINDS)[number];

/** An inclusive `[min, max]` slider range. */
export type Range = readonly [min: number, max: number];

/**
 * Apparent radius of the sun's disc as drawn, radians.
 *
 * The true figure is 0.00465 (0.27°), which at a 55° field of view is about
 * eight pixels across on a 1600-wide viewport — correct, and far too small to
 * read as the sun. Enlarged, as every flight sim does.
 *
 * It lives here, next to the data model, rather than inside the dome that draws
 * it, because more than one thing has to agree on it: the sky dome renders the
 * disc, and the god-ray pass needs an occludable proxy that subtends *exactly*
 * the same angle or the shafts come from a sun that is visibly the wrong size.
 */
export const SUN_DISC_ANGULAR_RADIUS = 0.0125;

/** The same, for the moon. Slightly larger, as the real one appears. */
export const MOON_DISC_ANGULAR_RADIUS = 0.02;

// ---------------------------------------------------------------------------
// Sun
// ---------------------------------------------------------------------------

export interface SunSpec {
  /**
   * Position in the day, `[0, 1)`, wrapping: 0 = midnight, 0.25 = sunrise,
   * 0.5 = solar noon, 0.75 = sunset.
   *
   * A full cycle, not the half-day arc the editor used to expose. Night was
   * unreachable there — the slider ran 0.02→0.98 across a single `t * PI`
   * sweep — which is why "time of day" could never produce a night sky no
   * matter where you dragged it.
   */
  timeOfDay: number;
  /** Compass bearing the sun rises from, radians about +Y. Rotates the whole arc. */
  azimuth: number;
  /**
   * Tilt of the arc away from the zenith, radians. Stands in for latitude and
   * season together: peak elevation is exactly `PI/2 - tilt`, and sunrise stays
   * pinned to `timeOfDay = 0.25` whatever it is set to, which is what makes the
   * slider predictable to author against.
   */
  tilt: number;
  /** Directional light multiplier at full elevation. */
  intensity: number;
  /** Ambient/hemisphere fill multiplier. */
  ambient: number;
  /**
   * How far the physically-derived sun colour is pulled back toward white.
   *
   * 0 keeps raw Beer-Lambert extinction — a horizon sun goes deep blood red and
   * very dark, because that is what the air actually does to it. 1 renormalises
   * to full brightness and keeps only the hue. Sunsets want ~0.6: red, but
   * still lighting the scene.
   */
  colorPreservation: number;
}

export const SUN_RANGES = {
  timeOfDay: [0, 1],
  azimuth: [-Math.PI, Math.PI],
  tilt: [0, 1.3],
  intensity: [0, 6],
  ambient: [0, 3],
  colorPreservation: [0, 1],
} as const satisfies Record<keyof SunSpec, Range>;

// ---------------------------------------------------------------------------
// Sky
// ---------------------------------------------------------------------------

export interface SkySpec {
  /**
   * Which implementation draws the sky. See {@link SKY_RENDERERS}.
   *
   * Lives on the spec rather than beside the quality tier because it is a
   * *look*, not a budget — the same reason `clouds.renderer` does. The game caps
   * it by tier on top of this; a world asking for less than its tier allows is
   * an authored decision and is honoured.
   */
  renderer: SkyRendererId;
  /**
   * Which authored look the volumetric sky is built on. See {@link SKY_LOOKS}.
   *
   * Ignored by the gradient renderer, which has no such substrate — it derives
   * everything it draws from the fields below. Stored regardless, so switching
   * renderer back and forth does not lose it.
   */
  look: SkyLookId;
  /**
   * The author's changes on top of that look, as `{ [control id]: value }`.
   *
   * The marched sky is not driven by the fields below it — those describe the
   * gradient dome, and translating them onto a my-sky preset overwrote 33 of the
   * preset's own values, which is what made every look render as the same
   * weather. So the volumetric sky loads its look whole and this is how an
   * author disagrees with it: a sparse record over `src/sky/controls.ts`, which
   * is my-sky's own parameter list.
   *
   * **Sparse on purpose.** It holds only what somebody moved, so changing look
   * changes everything they did not touch — which is the entire point of
   * choosing a look — and a saved project does not pin forty numbers against a
   * preset that may be retuned later.
   *
   * Ignored by the gradient renderer, and kept when it is selected, for the same
   * reason `look` itself is.
   */
  overrides: Readonly<Record<string, number>>;
  /** Aerosol load: 1 is arctic-clear, ~2–4 a normal day, 10+ thick haze. */
  turbidity: number;
  /** Rayleigh (molecular, blue) scattering multiplier. */
  rayleigh: number;
  /** Mie (aerosol, white/forward) scattering multiplier. */
  mie: number;
  /** Forward-scatter tightness of the aureole around the sun, 0..0.99. */
  mieDirectionality: number;
  /** Linear exposure applied to the sky radiance before tone mapping. */
  exposure: number;
  /** Art-direction multipliers over the physical result. */
  zenithTint: string;
  horizonTint: string;
  /** Colour of the dome below the horizon (ground bounce). */
  groundTint: string;
  /** 0 desaturates the sky to grey, 1 leaves it, >1 pushes it. */
  saturation: number;
  /** Star brightness at full night; faded by sun elevation at render time. */
  starIntensity: number;
  moonIntensity: number;
  /** 0 = new moon, 0.5 = full, 1 = new again. */
  moonPhase: number;
}

export const SKY_RANGES = {
  turbidity: [1, 12],
  rayleigh: [0, 4],
  mie: [0, 4],
  mieDirectionality: [0, 0.99],
  exposure: [0.05, 4],
  saturation: [0, 2],
  starIntensity: [0, 2],
  moonIntensity: [0, 2],
  moonPhase: [0, 1],
} as const satisfies Partial<Record<keyof SkySpec, Range>>;

// ---------------------------------------------------------------------------
// Clouds
// ---------------------------------------------------------------------------

/**
 * One cloud deck.
 *
 * Every field here is renderer-independent on purpose. `billboard`, `hybrid`
 * and `volumetric` all read this same object, so switching renderer changes
 * fidelity and never the weather — a storm stays a storm when you drop from
 * volumetric to billboards on a weak GPU. Where a renderer cannot express a
 * field (billboards have no `detail` erosion to speak of) it approximates it
 * rather than ignoring it, and says so in its own docs.
 */
export interface CloudLayerSpec {
  enabled: boolean;
  /** Fraction of sky covered, 0 = clear, 1 = solid overcast. */
  coverage: number;
  /** Optical density of what *is* covered — thin wisps vs. a dark storm base. */
  density: number;
  /** Deck base above sea level, metres. */
  altitude: number;
  /** Vertical extent of the deck, metres. */
  thickness: number;
  /** 0 = heaped cumulus towers, 1 = a flat stratus sheet. */
  stratiform: number;
  /** Strength of the high-frequency worley erosion that gives cauliflower edges. */
  detail: number;
  /** Scale of the base shape noise, metres per period. Larger = bigger clouds. */
  featureSize: number;
  /** Metres/second along `windDirection`. */
  windSpeed: number;
  windDirection: number;
  /**
   * Horizontal displacement from the deck's base to its top, metres.
   *
   * Wind shear. A real deck sits in air that moves faster with altitude, so its
   * crown trails downwind of its base and the whole cloud *leans*. Applying one
   * wind offset at every height — which is what we did — builds perfectly
   * vertical columns, and a sky full of them is one of the plainer tells that
   * something is computer-generated.
   */
  windSkew: number;
  /**
   * How fast the shape itself changes, metres of noise-space per second.
   *
   * Distinct from `windSpeed`, which only *translates* the deck. Without this a
   * cloud is a rigid object sliding across the sky: it never billows, never
   * grows a new turret, never dissipates. The reference runs it at roughly a
   * third to three-quarters of the wind speed.
   */
  evolutionSpeed: number;
  /** Beer-Lambert extinction — how fast light dies inside the cloud. */
  absorption: number;
  /** In-scatter gain — overall brightness of the lit side. */
  scatter: number;
  /** Forward Henyey-Greenstein lobe: the bright rim when you look toward the sun. */
  silverLining: number;
  /** Tightness of that lobe, 0..0.99. */
  silverSpread: number;
  /** Beer-Powder term — darkens cloud *edges* the way real sugar-lit cloud does. */
  powder: number;

  /**
   * Fraction of light surviving each scattering event, 0..1.
   *
   * Near-white for water droplets — cloud is bright because almost nothing is
   * absorbed, only redirected. Lower values are how you get dirty, smoky cloud.
   */
  scatteringAlbedo: number;
  /**
   * How much more covered the sky looks toward the horizon, 0..1.
   *
   * Not a cheat. Looking level you see through the deck lengthways and the gaps
   * fill in; looking up you see through its thickness and they do not. Without
   * it a deck reads as a flat ceiling with a suspiciously clean edge.
   */
  horizonCoverage: number;
  /**
   * Where cloud starts dissolving into haze, and where it has gone entirely,
   * as fractions of the renderer's maximum march distance.
   *
   * The alternative is what the raymarch used to do: stop marching at a fixed
   * distance and leave a hard band of cloud ending in mid-air across the sky.
   */
  horizonMeltStart: number;
  horizonMeltEnd: number;
  /**
   * Erosion strength at the deck's base and at its top.
   *
   * They differ in reality and it is most of what distinguishes cloud types: a
   * cumulus has a soft wispy base and a hard cauliflower crown, a stratus is
   * eroded evenly. One `detail` number cannot say that.
   */
  erosionBase: number;
  erosionPeak: number;
  /** 0 = rounded billows, 1 = torn wispy filaments. */
  erosionShape: number;
  /**
   * How hard the Worley falloff carves the base shape, 0..2.
   *
   * Low leaves solid, billowy masses; high eats them into lace. It was fixed at
   * 0.9 here while the reference varies it from 0.41 on its fair-weather look to
   * 1.72 on its stylised one — a difference of exactly the kind that decides
   * whether a cloud reads as a heap or as a wisp.
   *
   * Volumetric only: it shapes a density field, and a camera-facing quad has no
   * density field to carve. See `erosionBase`.
   */
  baseStrength: number;
  /** Softness of the deck's top and bottom surfaces, as a fraction of its thickness. */
  edgeSoftness: number;
  /** How much darker the underside is than the top, 0..1. */
  baseShadow: number;
  /**
   * How far up the deck that darkening reaches, as a fraction of its thickness.
   *
   * **This is what stops the base shadow eating the whole cloud.** The surface
   * the camera actually sees — where the ray's optical depth first reaches 1 —
   * sits only about a tenth of the way into the deck, so a shadow ramped across
   * the *full* height multiplies almost every visible pixel by nearly its
   * minimum. That is precisely what made our clouds read dark on the side facing
   * the viewer while the reference's read bright: their base shadow is confined
   * to the bottom 5-13 % of the deck, and above that band there is none at all.
   */
  baseShadowHeight: number;
  /**
   * Gain on the multiple-scattering term, i.e. cloud brightness.
   *
   * Single scattering alone renders cloud as smoke: the light that makes a
   * cumulus brilliant white has bounced many times, and no practical march can
   * follow all of it. The octave approximation stands in for those orders and
   * this scales how much they contribute — the one honest dial for "my clouds
   * are too dark", and the reference runs it at 2 for its fair-weather look.
   */
  multipleScattering: number;
  /** Ground colour bounced back up onto the cloud base. */
  groundBounceTint: string;
  /** Strength of that bounce. */
  groundBounce: number;
  /** Sky/ambient colour reaching the shaded underside. */
  ambientTint: string;
  /** Albedo of the lit side. */
  baseTint: string;
}

export const CLOUD_LAYER_RANGES = {
  coverage: [0, 1],
  density: [0, 2],
  altitude: [200, 12000],
  thickness: [50, 6000],
  stratiform: [0, 1],
  detail: [0, 1],
  featureSize: [200, 8000],
  windSpeed: [0, 60],
  windSkew: [0, 4000],
  evolutionSpeed: [0, 200],
  windDirection: [-Math.PI, Math.PI],
  absorption: [0, 4],
  scatter: [0, 4],
  silverLining: [0, 3],
  silverSpread: [0, 0.99],
  powder: [0, 1],
  scatteringAlbedo: [0, 1],
  horizonCoverage: [0, 1],
  horizonMeltStart: [0, 1],
  horizonMeltEnd: [0, 1],
  erosionBase: [0, 5],
  erosionPeak: [0, 5],
  erosionShape: [0, 1],
  baseStrength: [0, 2],
  edgeSoftness: [0, 0.5],
  baseShadow: [0, 1],
  baseShadowHeight: [0.01, 1],
  multipleScattering: [0, 4],
  groundBounce: [0, 2],
} as const satisfies Partial<Record<keyof CloudLayerSpec, Range>>;

export interface CloudscapeSpec {
  renderer: CloudRendererId;
  quality: QualityTier;
  /** The cumulus/stratus deck you fly through. */
  low: CloudLayerSpec;
  /** Thin high cirrus. Same maths, different numbers. */
  high: CloudLayerSpec;
}

// ---------------------------------------------------------------------------
// Weather
// ---------------------------------------------------------------------------

export interface WeatherSpec {
  /**
   * `FogExp2` density **authored against the reference world span**, never
   * handed to a renderer raw — see the editor's `modules/weather/fogDensity.ts`
   * for why a preset tuned on a 512-unit scene is a wall of colour 2 km into a
   * 92 km one.
   */
  fogDensity: number;
  fogColor: string;
  /**
   * Exponential falloff of ground-hugging fog, per metre. 0 disables the height
   * term and leaves plain distance fog.
   */
  fogHeightFalloff: number;
  /** Altitude the height fog is anchored to, metres. */
  fogHeight: number;
  precipitation: PrecipitationKind;
  /** 0 = none, 1 = the heaviest the preset library asks for. */
  precipitationRate: number;
  /** Metres/second at ground level, along `windDirection`. */
  windSpeed: number;
  windDirection: number;
  /** Mean strikes per minute. 0 = no lightning. */
  lightning: number;
  /** Surface wetness, 0..1 — darkens albedo and raises specular. */
  wetness: number;
}

export const WEATHER_RANGES = {
  fogDensity: [0, 0.05],
  fogHeightFalloff: [0, 0.05],
  fogHeight: [0, 4000],
  precipitationRate: [0, 1],
  windSpeed: [0, 60],
  windDirection: [-Math.PI, Math.PI],
  lightning: [0, 60],
  wetness: [0, 1],
} as const satisfies Partial<Record<keyof WeatherSpec, Range>>;

// ---------------------------------------------------------------------------

export interface AtmosphereSpec {
  sun: SunSpec;
  sky: SkySpec;
  clouds: CloudscapeSpec;
  weather: WeatherSpec;
}

/** A finite number inside `[min, max]`. */
export const inRange = (value: number, [min, max]: Range): boolean =>
  Number.isFinite(value) && value >= min && value <= max;

/** `#rgb` or `#rrggbb`. Anything else is a preset someone mistyped. */
const HEX_COLOR = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;

export const isHexColor = (value: unknown): value is string =>
  typeof value === 'string' && HEX_COLOR.test(value);

const checkRanges = (
  section: string,
  values: Record<string, unknown>,
  ranges: Record<string, Range>,
  issues: string[],
): void => {
  for (const key of Object.keys(ranges)) {
    const value = values[key];
    if (typeof value !== 'number' || !inRange(value, ranges[key])) {
      issues.push(`${section}.${key}: expected ${ranges[key][0]}..${ranges[key][1]}, got ${String(value)}`);
    }
  }
};

const checkColors = (section: string, values: Record<string, unknown>, keys: string[], issues: string[]): void => {
  for (const key of keys) {
    if (!isHexColor(values[key])) issues.push(`${section}.${key}: expected #rrggbb, got ${String(values[key])}`);
  }
};

const checkLayer = (section: string, layer: CloudLayerSpec, issues: string[]): void => {
  checkRanges(section, layer as unknown as Record<string, unknown>, CLOUD_LAYER_RANGES, issues);
  checkColors(section, layer as unknown as Record<string, unknown>, ['ambientTint', 'baseTint', 'groundBounceTint'], issues);
  if (typeof layer.enabled !== 'boolean') issues.push(`${section}.enabled: expected boolean`);
};

/**
 * Every problem with a spec, as readable strings — empty means it is sound.
 *
 * Returns the whole list rather than throwing on the first one: a preset that
 * has drifted usually has several fields wrong at once, and fixing them one
 * reload at a time is miserable.
 */
export function validateAtmosphere(spec: AtmosphereSpec): string[] {
  const issues: string[] = [];

  checkRanges('sun', spec.sun as unknown as Record<string, unknown>, SUN_RANGES, issues);

  checkRanges('sky', spec.sky as unknown as Record<string, unknown>, SKY_RANGES, issues);
  checkColors('sky', spec.sky as unknown as Record<string, unknown>, ['zenithTint', 'horizonTint', 'groundTint'], issues);
  // Checked here rather than through `SKY_RANGES`, which is numeric-only by
  // type (`Partial<Record<keyof SkySpec, Range>>`) — an enum has no min and max.
  if (!(SKY_RENDERERS as readonly string[]).includes(spec.sky.renderer)) {
    issues.push(`sky.renderer: expected one of ${SKY_RENDERERS.join('|')}, got ${String(spec.sky.renderer)}`);
  }
  if (!(SKY_LOOKS as readonly string[]).includes(spec.sky.look)) {
    issues.push(`sky.look: expected one of ${SKY_LOOKS.join('|')}, got ${String(spec.sky.look)}`);
  }

  if (!(CLOUD_RENDERERS as readonly string[]).includes(spec.clouds.renderer)) {
    issues.push(`clouds.renderer: expected one of ${CLOUD_RENDERERS.join('|')}, got ${String(spec.clouds.renderer)}`);
  }
  if (!(QUALITY_TIERS as readonly string[]).includes(spec.clouds.quality)) {
    issues.push(`clouds.quality: expected one of ${QUALITY_TIERS.join('|')}, got ${String(spec.clouds.quality)}`);
  }
  checkLayer('clouds.low', spec.clouds.low, issues);
  checkLayer('clouds.high', spec.clouds.high, issues);

  checkRanges('weather', spec.weather as unknown as Record<string, unknown>, WEATHER_RANGES, issues);
  checkColors('weather', spec.weather as unknown as Record<string, unknown>, ['fogColor'], issues);
  if (!(PRECIPITATION_KINDS as readonly string[]).includes(spec.weather.precipitation)) {
    issues.push(`weather.precipitation: expected one of ${PRECIPITATION_KINDS.join('|')}`);
  }

  return issues;
}

/** Structural deep copy. Presets are frozen exemplars; editors mutate copies. */
export const cloneAtmosphere = (spec: AtmosphereSpec): AtmosphereSpec => ({
  sun: { ...spec.sun },
  // `overrides` is the one nested value on `sky`, so it is copied explicitly —
  // a shared record would let an edit to one clone reach every other.
  sky: { ...spec.sky, overrides: { ...spec.sky.overrides } },
  clouds: {
    renderer: spec.clouds.renderer,
    quality: spec.clouds.quality,
    low: { ...spec.clouds.low },
    high: { ...spec.clouds.high },
  },
  weather: { ...spec.weather },
});
