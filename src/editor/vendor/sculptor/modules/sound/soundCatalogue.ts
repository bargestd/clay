/**
 * The sound library, plus every piece of maths the Sound module can be tested on
 * without a browser.
 *
 * There are **no audio files in this repository**, so a "sound source" here is a
 * named preset: a category, a suggested reach, and a recipe for synthesising a
 * stand-in. That is a deliberate shape rather than a stopgap — what a world
 * document has to store is *which ambience plays where and how far it carries*,
 * and that survives whatever sample library eventually backs it. Only
 * `renderVoiceSamples` gets thrown away on the day real files arrive.
 *
 * Everything in this file is pure and engine-free — no `three`, no React, no
 * `AudioContext` — so it is unit-testable in Node and safe to import anywhere.
 * The Web Audio wiring lives next door in `soundPreview.ts`.
 */
import { clamp, mulberry32 } from '@sculptor/math/prng';
import { wrapTimeOfDay } from '../../../atmosphere';

/* ---------------------------- the catalogue ---------------------------- */

export const SOUND_CATEGORIES = ['Weather', 'Water', 'Wildlife', 'Urban', 'Machinery'] as const;
export type SoundCategory = (typeof SOUND_CATEGORIES)[number];

/**
 * How a preset is synthesised.
 *
 * Three voices cover the whole catalogue because natural ambience really does
 * fall into three classes: turbulent media (air, water, a hundred overlapping
 * voices) are broadband noise, powered machinery is a harmonic stack on a shaft
 * frequency, and animals emit short narrow-band calls with silence between them.
 * A fourth voice would be a fourth code path with nothing new to say.
 */
export const SOUND_VOICES = ['noise', 'tone', 'chirp'] as const;
export type SoundVoice = (typeof SOUND_VOICES)[number];

export const SOUND_FILTERS = ['lowpass', 'bandpass', 'highpass'] as const;
export type SoundFilter = (typeof SOUND_FILTERS)[number];

export interface SoundVoiceSpec {
  voice: SoundVoice;
  /** Centre frequency in Hz: the filter's corner for `noise`, the fundamental for `tone`/`chirp`. */
  hz: number;
  /** Filter shape applied to the rendered buffer by the preview graph. */
  filter: SoundFilter;
  /** Filter resonance. Past ~2 the band narrows from a colour into a whistle. */
  q: number;
  /**
   * Slow amplitude modulation in Hz — gusts, swells, a car passing. `0` is a
   * dead-steady bed. Applied by an LFO in the audio graph rather than baked into
   * the buffer, so changing Pitch re-tunes the sound without also speeding up
   * the weather.
   */
  swellHz: number;
  /** How deep that modulation cuts, 0..1. */
  swellDepth: number;
  /** `chirp` only: calls per second. */
  burstHz?: number;
}

/** Everything a preset suggests for a freshly placed emitter. */
export interface SoundDefaults {
  /** 0..1. */
  volume: number;
  /** Metres of full-volume core. */
  innerRadius: number;
  /** Metres at which the source is silent. */
  outerRadius: number;
  /** Playback-rate multiplier. */
  pitch: number;
  loop: boolean;
  timeWindow: SoundTimeWindow;
}

export interface SoundSourceDef {
  /** Stable across runs — a saved world stores this string. */
  id: string;
  name: string;
  category: SoundCategory;
  /** Emoji shown on the library card. */
  icon: string;
  /** Lowercased search terms. */
  tags: readonly string[];
  /** One line of why this preset sounds the way it does; the card's tooltip. */
  blurb: string;
  defaults: Readonly<SoundDefaults>;
  voice: Readonly<SoundVoiceSpec>;
}

/**
 * The window every preset that is not scheduled ships with: switched off, so the
 * emitter plays at every hour, but pre-loaded with daylight. Flipping the toggle
 * then does something legible immediately instead of landing on a zero-length
 * window the author has to discover the handles for.
 */
const ALWAYS: SoundTimeWindow = { enabled: false, start: 6 / 24, end: 19 / 24 };

export const SOUND_CATALOGUE: readonly SoundSourceDef[] = [
  {
    id: 'wind',
    name: 'Wind',
    category: 'Weather',
    icon: '🌬',
    tags: ['wind', 'air', 'gust', 'ambience', 'ridge'],
    blurb: 'Broadband turbulence, low-passed, with slow gain swells for the gusts.',
    defaults: { volume: 0.5, innerRadius: 60, outerRadius: 320, pitch: 1, loop: true, timeWindow: ALWAYS },
    voice: { voice: 'noise', hz: 520, filter: 'lowpass', q: 0.6, swellHz: 0.11, swellDepth: 0.65 },
  },
  {
    id: 'rain',
    name: 'Rain',
    category: 'Weather',
    icon: '🌧',
    tags: ['rain', 'weather', 'water', 'storm'],
    // Thousands of droplet impacts a second superpose into something very close
    // to white noise, tilted bright by the small impact areas — hence a highpass
    // and almost no modulation. What varies in real rain is the shower, not the
    // second-to-second level.
    blurb: 'Dense droplet impacts: near-white noise, tilted bright, barely modulated.',
    defaults: { volume: 0.45, innerRadius: 80, outerRadius: 400, pitch: 1, loop: true, timeWindow: ALWAYS },
    voice: { voice: 'noise', hz: 1800, filter: 'highpass', q: 0.5, swellHz: 0.35, swellDepth: 0.14 },
  },
  {
    id: 'thunder',
    name: 'Distant Thunder',
    category: 'Weather',
    icon: '⛈',
    tags: ['thunder', 'storm', 'rumble', 'weather'],
    // Air absorbs high frequencies over kilometres, so what reaches a listener
    // several km from the strike is the low rumble only. The deep, very slow
    // swell is the roll as the sound arrives from successive parts of the channel.
    blurb: 'Kilometres of air absorb the crack; only the rolling low rumble arrives.',
    defaults: { volume: 0.6, innerRadius: 250, outerRadius: 1200, pitch: 1, loop: false, timeWindow: ALWAYS },
    voice: { voice: 'noise', hz: 95, filter: 'lowpass', q: 0.9, swellHz: 0.05, swellDepth: 0.9 },
  },
  {
    id: 'river',
    name: 'River',
    category: 'Water',
    icon: '🏞',
    tags: ['river', 'stream', 'creek', 'water', 'brook'],
    blurb: 'Mid-band burble — bubbles collapsing over a bed, not a broadband roar.',
    defaults: { volume: 0.55, innerRadius: 18, outerRadius: 110, pitch: 1, loop: true, timeWindow: ALWAYS },
    voice: { voice: 'noise', hz: 900, filter: 'bandpass', q: 1.1, swellHz: 0.8, swellDepth: 0.28 },
  },
  {
    id: 'waterfall',
    name: 'Waterfall',
    category: 'Water',
    icon: '💦',
    tags: ['waterfall', 'falls', 'cascade', 'water'],
    blurb: 'A wide, bright, nearly steady wall of noise — a river with no gaps in it.',
    defaults: { volume: 0.7, innerRadius: 30, outerRadius: 220, pitch: 1, loop: true, timeWindow: ALWAYS },
    voice: { voice: 'noise', hz: 1400, filter: 'bandpass', q: 0.6, swellHz: 0.2, swellDepth: 0.12 },
  },
  {
    id: 'ocean',
    name: 'Ocean Surf',
    category: 'Water',
    icon: '🌊',
    tags: ['ocean', 'sea', 'surf', 'waves', 'beach', 'shore'],
    // ~0.09 Hz is one breaker every eleven seconds, which is an ordinary open-coast
    // swell period. Getting this wrong is instantly audible: at 1 Hz it is a
    // washing machine, at 0.02 Hz nothing appears to be happening.
    blurb: 'One breaker every eleven seconds — the swell period does all the work.',
    defaults: { volume: 0.65, innerRadius: 90, outerRadius: 560, pitch: 1, loop: true, timeWindow: ALWAYS },
    voice: { voice: 'noise', hz: 380, filter: 'lowpass', q: 0.7, swellHz: 0.09, swellDepth: 0.85 },
  },
  {
    id: 'birdsong',
    name: 'Birdsong',
    category: 'Wildlife',
    icon: '🐦',
    tags: ['bird', 'birds', 'song', 'forest', 'dawn', 'wildlife'],
    blurb: 'Narrow-band whistles in short phrases, gliding upward. Dawn chorus by default.',
    // The default window is the dawn chorus, which is the one piece of scheduling
    // an author would otherwise have to look up.
    defaults: {
      volume: 0.4,
      innerRadius: 25,
      outerRadius: 160,
      pitch: 1,
      loop: true,
      timeWindow: { enabled: true, start: 4.5 / 24, end: 10 / 24 },
    },
    voice: { voice: 'chirp', hz: 3100, filter: 'bandpass', q: 6, swellHz: 0, swellDepth: 0, burstHz: 1.6 },
  },
  {
    id: 'crickets',
    name: 'Crickets',
    category: 'Wildlife',
    icon: '🦗',
    tags: ['cricket', 'crickets', 'night', 'insects', 'wildlife'],
    blurb: 'A fast, very narrow 4.6 kHz stridulation. Runs dusk to dawn by default.',
    defaults: {
      volume: 0.35,
      innerRadius: 20,
      outerRadius: 130,
      pitch: 1,
      loop: true,
      // Dusk to dawn — a window that wraps past midnight, which is the normal
      // case for anything nocturnal rather than an edge case.
      timeWindow: { enabled: true, start: 19.5 / 24, end: 5.5 / 24 },
    },
    voice: { voice: 'chirp', hz: 4600, filter: 'bandpass', q: 9, swellHz: 0, swellDepth: 0, burstHz: 7 },
  },
  {
    id: 'traffic',
    name: 'Road Traffic',
    category: 'Urban',
    icon: '🚗',
    tags: ['traffic', 'road', 'cars', 'city', 'urban', 'highway'],
    // Tyre-on-road noise dominates above ~40 km/h and is low and broad; the
    // half-hertz swell is individual vehicles passing.
    blurb: 'Low tyre roar with a half-hertz swell — individual vehicles going by.',
    defaults: { volume: 0.4, innerRadius: 35, outerRadius: 280, pitch: 1, loop: true, timeWindow: ALWAYS },
    voice: { voice: 'noise', hz: 220, filter: 'lowpass', q: 0.8, swellHz: 0.45, swellDepth: 0.35 },
  },
  {
    id: 'crowd',
    name: 'Crowd Murmur',
    category: 'Urban',
    icon: '👥',
    tags: ['crowd', 'people', 'market', 'chatter', 'urban', 'babble'],
    // Enough overlapping talkers and the words disappear, leaving the vocal
    // formant band — which is why a bandpass around 700 Hz reads as "people"
    // and a lowpass at the same level reads as "wind".
    blurb: 'Enough talkers and words vanish, leaving the vocal formant band.',
    defaults: { volume: 0.4, innerRadius: 22, outerRadius: 150, pitch: 1, loop: true, timeWindow: ALWAYS },
    voice: { voice: 'noise', hz: 700, filter: 'bandpass', q: 1.4, swellHz: 0.6, swellDepth: 0.3 },
  },
  {
    id: 'machinery',
    name: 'Machinery',
    category: 'Machinery',
    icon: '⚙️',
    tags: ['machine', 'machinery', 'engine', 'generator', 'industrial', 'hum'],
    // Rotating plant radiates at its shaft frequency and the harmonics above it,
    // so this is the one preset that is a tone rather than noise. The 3 Hz swell
    // is beating between two units running at slightly different speeds.
    blurb: 'A harmonic stack on the shaft frequency, with two units beating against each other.',
    defaults: { volume: 0.35, innerRadius: 12, outerRadius: 110, pitch: 1, loop: true, timeWindow: ALWAYS },
    voice: { voice: 'tone', hz: 62, filter: 'lowpass', q: 2, swellHz: 3.2, swellDepth: 0.18 },
  },
];

export const DEFAULT_SOUND_SOURCE = 'wind';

const BY_ID = new Map(SOUND_CATALOGUE.map((def) => [def.id, def]));

export const soundSourceById = (id: string): SoundSourceDef | undefined => BY_ID.get(id);

/**
 * The preset for `id`, or the fallback.
 *
 * Never `undefined`, because every consumer — the panel, the gizmo, the preview
 * — would otherwise have to decide independently what an unknown id means, and
 * a world saved against a preset that has since been renamed must still open. It
 * degrades to Wind rather than to a blank panel or a thrown render.
 */
export const soundSourceOrDefault = (id: string): SoundSourceDef =>
  BY_ID.get(id) ?? BY_ID.get(DEFAULT_SOUND_SOURCE) ?? SOUND_CATALOGUE[0];

/**
 * Filter the library the way the panel does: a category (or `'All'`) plus a
 * free-text query matched against the name *and* the tags.
 *
 * A near-twin of `filterAssets` in the assets module, which cannot be reused as
 * it stands: it is typed to `AssetDef`, whose `kind` is a closed union of model
 * kinds that a sound preset can never be a member of. Six lines here is cheaper
 * than widening that type for a caller it was not written for.
 */
export function filterSoundSources(
  list: readonly SoundSourceDef[],
  category: string,
  query: string,
): SoundSourceDef[] {
  const q = query.trim().toLowerCase();
  return list.filter((def) => {
    if (category !== 'All' && def.category !== category) return false;
    if (!q) return true;
    return def.name.toLowerCase().includes(q) || def.tags.some((t) => t.includes(q));
  });
}

/* ------------------------------ parameters ----------------------------- */

/**
 * A time-of-day gate, in the editor's own clock unit: `timeOfDay ∈ [0, 1)`, the
 * same one `atmosphere.sun.timeOfDay` is in. Storing hours here would mean two
 * clocks in one editor and a conversion at every comparison.
 */
export interface SoundTimeWindow {
  enabled: boolean;
  start: number;
  end: number;
}

export interface SoundParams extends SoundDefaults {
  /** A `SOUND_CATALOGUE` id. */
  sourceId: string;
}

export const SOUND_LIMITS = {
  volume: [0, 1],
  radius: [0, 1500],
  /** Playback rate. An octave down and two up: past that a loop reads as a fault. */
  pitch: [0.5, 4],
} as const;

/**
 * The smallest gap allowed between the inner and outer radii, in metres.
 *
 * The falloff divides by `outer - inner`, so a coincident pair is a division by
 * zero — and a zero-width falloff is a hard on/off edge, which is the one thing
 * a distance model exists to avoid.
 */
export const MIN_FALLOFF_SPAN = 1;

/**
 * JSON has neither `Infinity` nor `NaN` — both come back as `null` — so anything
 * that is not a finite number is treated as absent, exactly as the world format
 * treats it (`src/world-format/`).
 */
const num = (value: unknown, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

function windowFrom(value: unknown, fallback: SoundTimeWindow): SoundTimeWindow {
  if (typeof value !== 'object' || value === null) return { ...fallback };
  const w = value as Record<string, unknown>;
  return {
    enabled: typeof w.enabled === 'boolean' ? w.enabled : fallback.enabled,
    start: wrapTimeOfDay(num(w.start, fallback.start)),
    end: wrapTimeOfDay(num(w.end, fallback.end)),
  };
}

/**
 * Read an entity's `data` payload into typed, clamped, self-consistent params.
 *
 * The single door between untyped storage and everything that draws or plays a
 * sound, so the gizmo and the preview can never disagree about what a partially
 * written (or hand-edited, or migrated) payload means.
 */
export function soundParamsFrom(data: Readonly<Record<string, unknown>>): SoundParams {
  const def = soundSourceOrDefault(typeof data.sourceId === 'string' ? data.sourceId : DEFAULT_SOUND_SOURCE);
  const d = def.defaults;
  const innerRadius = clamp(num(data.innerRadius, d.innerRadius), SOUND_LIMITS.radius[0], SOUND_LIMITS.radius[1]);
  return {
    sourceId: def.id,
    volume: clamp(num(data.volume, d.volume), SOUND_LIMITS.volume[0], SOUND_LIMITS.volume[1]),
    innerRadius,
    outerRadius: Math.max(
      innerRadius + MIN_FALLOFF_SPAN,
      clamp(num(data.outerRadius, d.outerRadius), SOUND_LIMITS.radius[0], SOUND_LIMITS.radius[1]),
    ),
    pitch: clamp(num(data.pitch, d.pitch), SOUND_LIMITS.pitch[0], SOUND_LIMITS.pitch[1]),
    loop: typeof data.loop === 'boolean' ? data.loop : d.loop,
    timeWindow: windowFrom(data.timeWindow, d.timeWindow),
  };
}

/**
 * Move the inner radius, pushing the outer one ahead of it if they would collide.
 *
 * The alternative — clamping the inner radius at `outer - span` — makes the
 * slider stop dead under the author's finger with no explanation. Pushing keeps
 * the drag going and preserves the gesture's intent ("I want a bigger core").
 */
export function withInnerRadius(params: SoundParams, inner: number): SoundParams {
  const innerRadius = clamp(num(inner, params.innerRadius), SOUND_LIMITS.radius[0], SOUND_LIMITS.radius[1]);
  return { ...params, innerRadius, outerRadius: Math.max(params.outerRadius, innerRadius + MIN_FALLOFF_SPAN) };
}

/** The mirror of {@link withInnerRadius}: dragging the outer radius down drags the core with it. */
export function withOuterRadius(params: SoundParams, outer: number): SoundParams {
  const outerRadius = clamp(
    num(outer, params.outerRadius),
    SOUND_LIMITS.radius[0] + MIN_FALLOFF_SPAN,
    SOUND_LIMITS.radius[1],
  );
  return { ...params, outerRadius, innerRadius: Math.min(params.innerRadius, outerRadius - MIN_FALLOFF_SPAN) };
}

/* -------------------------------- falloff ------------------------------ */

/**
 * Distance attenuation, 1 inside the core and 0 past the outer radius.
 *
 * A raised cosine rather than the linear ramp a `PannerNode` would give, because
 * linear falloff has a slope discontinuity at *both* boundaries: gain jumps from
 * a flat 0 to −1/(outer−inner) the instant the listener leaves the core, which is
 * audible as a click at the edge of every emitter in the world. The cosine's
 * derivative is zero at both ends, so the two crossings are inaudible — and it
 * still spends most of its travel in the middle, where the useful range is.
 */
export function falloffGain(distance: number, inner: number, outer: number): number {
  if (!Number.isFinite(distance)) return 0;
  const near = Math.max(0, inner);
  const far = Math.max(near + MIN_FALLOFF_SPAN, outer);
  if (distance <= near) return 1;
  if (distance >= far) return 0;
  return 0.5 * (1 + Math.cos((Math.PI * (distance - near)) / (far - near)));
}

/** The gain an emitter is actually heard at, volume included. */
export const soundGainAt = (distance: number, params: SoundParams): number =>
  params.volume * falloffGain(distance, params.innerRadius, params.outerRadius);

/**
 * Is the emitter scheduled to play at `timeOfDay` (0..1)?
 *
 * A window whose end precedes its start **wraps past midnight** — 19:00 → 05:00
 * is the ordinary case for anything nocturnal, not a mistake to be corrected. A
 * zero-length window is read as "all day": an author who has enabled the toggle
 * but not yet moved either handle wants a schedule, not silence.
 */
export function isAudibleAt(timeOfDay: number, window: SoundTimeWindow): boolean {
  if (!window.enabled) return true;
  const now = wrapTimeOfDay(timeOfDay);
  const start = wrapTimeOfDay(window.start);
  const end = wrapTimeOfDay(window.end);
  if (start === end) return true;
  return start < end ? now >= start && now < end : now >= start || now < end;
}

/* ------------------------------ synthesis ------------------------------ */

/** Peak the rendered buffer is normalised to, leaving headroom for the filter's resonance. */
const RENDER_PEAK = 0.9;

/** Partials in a `tone` voice. Six is enough to read as machinery and cheap to sum. */
const TONE_HARMONICS = 6;

/** How far a `chirp` glides upward over its length, as a fraction of the fundamental. */
const CHIRP_SWEEP = 0.12;

/** Fraction of the gap between calls that a single call occupies. */
const CHIRP_DUTY = 0.35;

function fillNoise(out: Float32Array, seed: number): void {
  // Seeded rather than `Math.random()`: the same preset must preview identically
  // every time, or an author A/B-ing two radii is also A/B-ing two noise fields.
  // White noise needs no seam treatment — the join is just one more random
  // sample — though the *pattern* repeating is why the buffer is seconds long.
  const rnd = mulberry32(seed);
  for (let i = 0; i < out.length; i++) out[i] = rnd() * 2 - 1;
}

function fillTone(out: Float32Array, duration: number, hz: number): void {
  const n = out.length;
  for (let h = 1; h <= TONE_HARMONICS; h++) {
    // A partial that does not complete a whole number of cycles inside the
    // buffer meets its own phase discontinuity at the loop seam — an audible
    // click once per buffer, forever. Rounding the cycle count detunes by a
    // fraction of a percent, which nobody can hear, and removes it entirely.
    const cycles = Math.max(1, Math.round(hz * h * duration));
    const amp = 1 / h;
    const w = (2 * Math.PI * cycles) / n;
    for (let i = 0; i < n; i++) out[i] += amp * Math.sin(w * i);
  }
}

function fillChirp(out: Float32Array, sampleRate: number, spec: SoundVoiceSpec): void {
  const n = out.length;
  // Whole calls per buffer, for the same seam reason as the harmonics above.
  const bursts = Math.max(1, Math.round((spec.burstHz ?? 2) * (n / sampleRate)));
  const period = n / bursts;
  const length = Math.max(1, Math.floor(period * CHIRP_DUTY));
  for (let b = 0; b < bursts; b++) {
    const start = Math.round(b * period);
    for (let i = 0; i < length; i++) {
      const t = i / length;
      // Raised-cosine envelope. A burst that starts or stops on a hard edge
      // clicks, and a click is broadband — the exact opposite of the narrow
      // whistle this voice exists to produce.
      const env = 0.5 * (1 - Math.cos(2 * Math.PI * t));
      // Real calls glide; a dead-steady sine reads as a test tone.
      const phase = (2 * Math.PI * spec.hz * (1 + CHIRP_SWEEP * t) * i) / sampleRate;
      out[(start + i) % n] += env * Math.sin(phase);
    }
  }
}

function normalisePeak(out: Float32Array, peak: number): void {
  let max = 0;
  for (let i = 0; i < out.length; i++) {
    const a = Math.abs(out[i]);
    if (a > max) max = a;
  }
  if (max === 0) return;
  const k = peak / max;
  for (let i = 0; i < out.length; i++) out[i] *= k;
}

/**
 * Render one loopable buffer of `spec` into `out`, in place.
 *
 * Deliberately raw: the filter, the swell and the volume are all applied by live
 * audio nodes downstream, so a slider move re-shapes what is already playing
 * instead of re-rendering seconds of samples on the main thread.
 */
export function renderVoiceSamples(
  out: Float32Array,
  sampleRate: number,
  spec: Readonly<SoundVoiceSpec>,
  seed: number,
): void {
  if (out.length === 0 || !(sampleRate > 0)) return;
  out.fill(0);
  switch (spec.voice) {
    case 'noise':
      fillNoise(out, seed);
      break;
    case 'tone':
      fillTone(out, out.length / sampleRate, spec.hz);
      break;
    case 'chirp':
      fillChirp(out, sampleRate, spec);
      break;
  }
  normalisePeak(out, RENDER_PEAK);
}
