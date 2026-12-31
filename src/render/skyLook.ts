// What the sky's settings do (time, sun, backdrop, clouds, weather, moon, stars), by the names a world keeps them under (world.json `settings`):
// the editor's rows (src/editor/panels/sky.tsx) and a game exported with a sky (src/player/packs/sky.ts) set them here, so both look the same.
// A value is undefined where this preset has no such thing. Nothing here runs a frame: a change is laid in once, the dear ones put together.
import * as THREE from 'three';
import { coalesce } from '../core/coalesce';
import { PRESETS as SKY_PRESETS, type SkyPresetName } from '../sky/vendor/presets';
import { dayTime, setDayTime, sunAt } from './dayTime';
import type { SettingValue } from '../data/worldEdits';
import type { Lighting } from './lighting';
import type { SharedUniforms } from './materials';
import type { Sky } from './sky';
import type { Weather } from './weather';

/** what they are set on */
export interface SkyParts { sky: Sky; lighting: Lighting | null; shared: SharedUniforms; weather(): Weather }
let parts: () => SkyParts = () => { throw new Error('no sky to set'); };
export const skyIs = (p: () => SkyParts): void => { parts = p; };
type Value = SettingValue;
export interface Setting { get(): Value | undefined; set(v: Value, all: Record<string, unknown>): void }

/** the sun's direction now, as compass bearing and height (degrees) */
const sunNow = (): { az: number; el: number } => { const h = parts(); return sunAt((h.lighting?.sun ?? h.sky.sun).position); };
let sunWant = { az: 0, el: 45 };
const applySun = coalesce(() => {
  const h = parts(), { az, el } = sunWant;
  if (h.lighting) { h.lighting.setSunAngles(az, el); return; }
  const a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
  h.sky.setSunDirection(new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)));
}, 100);

/** the volumetric sky's day look, re-baked (its weather map and colour table: one read-back) after the last change */
const cloudWant: Record<string, number> = {};
let lookWant: SkyPresetName | null = null;
/** the harmattan's dust in the sky (the weather): a thicker, whiter atmosphere */
let dustWant = 0;
const rebakeSky = coalesce(() => {
  const v = parts().lighting?.vsky;
  if (!v) return;
  const want = { ...cloudWant }, dust = dustWant;
  v.looks = {
    ...v.looks,
    day: {
      ...v.looks.day,
      preset: lookWant ?? v.looks.day.preset,
      tune: (p) => {
        const s = p.cloud.shape, w = p.cloud.wind;
        if (want.coverage !== undefined) s.coverage = want.coverage;
        if (want.density !== undefined) s.density = want.density;
        if (want.altitude !== undefined) s.altitude = want.altitude;
        if (want.windHeading !== undefined) w.heading = want.windHeading;
        if (want.windSpeed !== undefined) w.speed = want.windSpeed;
        if (dust > 0) {
          const a = p.atmosphere;
          a.turbidity *= 1 + 3 * dust; a.mieScatteringStrength *= 1 + 2.5 * dust; a.fogDensity *= 1 + 5 * dust;
          a.fogFarFadeStart *= 1 - 0.7 * dust;
        }
      },
    },
  };
  if (!v.night) v.apply();
}, 700);

const cloud = (k: 'coverage' | 'density' | 'altitude' | 'windHeading' | 'windSpeed'): Setting => ({
  get: () => {
    const st = parts().lighting?.vsky?.system.state;
    if (!st) return undefined;
    return k === 'windHeading' ? st.cloud.wind.heading : k === 'windSpeed' ? st.cloud.wind.speed : st.cloud.shape[k];
  },
  set: (v) => {
    const vs = parts().lighting?.vsky;
    const st = vs?.system.state;
    if (!vs || !st) return;
    // live: the library pushes its state into its uniforms every frame
    if (!vs.night) {
      if (k === 'windHeading') st.cloud.wind.heading = Number(v);
      else if (k === 'windSpeed') st.cloud.wind.speed = Number(v);
      else st.cloud.shape[k] = Number(v);
    }
    // (the cover dims the sun: ./weather.ts)
    if (k === 'coverage') parts().weather().set({ cover: Number(v) });
    cloudWant[k] = Number(v);
    rebakeSky();
  },
});

const light = (k: 'exposure' | 'sun' | 'hemi' | 'env'): Setting => ({
  get: () => {
    const L = parts().lighting;
    if (!L) return undefined;
    return k === 'exposure' ? L.look.day.grade.exposure : L.look.day[k];
  },
  set: (v) => {
    const L = parts().lighting;
    if (!L) return;
    const d = L.look.day;
    L.look = { ...L.look, day: k === 'exposure' ? { ...d, grade: { ...d.grade, exposure: Number(v) } } : { ...d, [k]: Number(v) } };
    L.apply();
  },
});

/** the night look's moon and stars (the volumetric sky's moonlit night, High and Ultra), re-applied when at night */
const nightWant: { phase?: number; moon?: number; stars?: number } = {};
const retuneNight = coalesce(() => {
  const v = parts().lighting?.vsky;
  if (!v) return;
  const want = { ...nightWant };
  v.looks = {
    ...v.looks,
    night: {
      ...v.looks.night,
      tune: (p) => {
        if (want.phase !== undefined) p.time.moon.phase = want.phase;
        if (want.moon !== undefined) p.time.moon.intensity = want.moon;
        if (want.stars !== undefined) p.nightSky.intensity = want.stars;
      },
    },
  };
  if (v.night) v.apply();
}, 400);
const night = (k: 'phase' | 'moon' | 'stars'): Setting => ({
  get: () => {
    const v = parts().lighting?.vsky;
    if (!v) return undefined;
    const p = SKY_PRESETS[v.looks.night.preset];
    return nightWant[k] ?? (k === 'phase' ? p.time.moon.phase : k === 'moon' ? p.time.moon.intensity : p.nightSky.intensity);
  },
  set: (v) => { nightWant[k] = Number(v); retuneNight(); },
});

/** the weathers there are: each its rain, dust, wind, lightning, how much of the sky is cloud, and the sky's look with it */
export const WEATHERS: Record<string, { label: string; rain: number; dust: number; wind: number; lightning: boolean; cover: number; look: SkyPresetName }> = {
  clear: { label: 'Clear', rain: 0, dust: 0, wind: 3, lightning: false, cover: 0.3, look: 'partlyCloudy' },
  harmattan: { label: 'Harmattan (dust, December to February)', rain: 0, dust: 0.75, wind: 5, lightning: false, cover: 0.08, look: 'hazy' },
  overcast: { label: 'Overcast', rain: 0, dust: 0, wind: 4, lightning: false, cover: 0.88, look: 'partlyCloudy' },
  rain: { label: 'Rain', rain: 0.55, dust: 0, wind: 6, lightning: false, cover: 0.93, look: 'stormyEvening' },
  storm: { label: 'Thunderstorm', rain: 1, dust: 0, wind: 12, lightning: true, cover: 0.98, look: 'thunderstorm' },
};
const blows = (k: 'rain' | 'dust' | 'wind' | 'windFrom'): Setting => ({
  get: () => parts().weather().state[k],
  set: (v) => {
    parts().weather().set({ [k]: Number(v) });
    // (the dust is in the sky too: its atmosphere thicker and whiter, baked again)
    if (k === 'dust' && Number(v) !== dustWant) { dustWant = Number(v); rebakeSky(); }
  },
});

/** every setting of the sky, by its row and its name in it */
export const SKY = {
  sky: {
    time: { get: () => dayTime(), set: (v) => setDayTime(Number(v)) },
    look: { get: () => parts().lighting?.vsky?.looks.day.preset, set: (v) => { lookWant = v as SkyPresetName; rebakeSky(); } },
  },
  sun: {
    sunAz: { get: () => sunNow().az, set: (v, d) => { sunWant = { az: Number(v), el: Number(d.sunEl ?? sunNow().el) }; applySun(); } },
    sunEl: { get: () => sunNow().el, set: (v, d) => { sunWant = { az: Number(d.sunAz ?? sunNow().az), el: Number(v) }; applySun(); } },
    sun: light('sun'),
  },
  skyBackdrop: {
    haze: { get: () => parts().shared.uHaze.value, set: (v) => { parts().shared.uHaze.value = Number(v); } },
    exposure: light('exposure'), hemi: light('hemi'), env: light('env'),
  },
  clouds: { coverage: cloud('coverage'), density: cloud('density'), altitude: cloud('altitude'), windHeading: cloud('windHeading'), windSpeed: cloud('windSpeed') },
  weather: {
    // (its cover dims the sun on every preset, the volumetric clouds or none; its numbers are the row's own, which the editor writes with it)
    preset: { get: () => 'clear', set: (v) => { parts().weather().set({ cover: (WEATHERS[String(v)] ?? WEATHERS.clear).cover }); } },
    rain: blows('rain'), dust: blows('dust'), wind: blows('wind'), windFrom: blows('windFrom'),
    lightning: { get: () => parts().weather().state.lightning, set: (v) => { parts().weather().set({ lightning: !!v }); } },
  },
  moon: { phase: night('phase'), moon: night('moon') },
  stars: { stars: night('stars') },
} satisfies Record<string, Record<string, Setting>>;

/** a saved world's sky, with no editor: what it says, in the rows' order. */
export function laySky(settings: Record<string, Record<string, unknown> | undefined>): void {
  for (const [row, fields] of Object.entries(SKY) as [string, Record<string, Setting>][]) {
    const said = settings[row];
    if (said) for (const [k, f] of Object.entries(fields)) if (said[k] !== undefined && f.get() !== undefined) f.set(said[k] as Value, said);
  }
}
