// The world's settings, each a row in Layers with its fields in Properties: the sky and its light, the ground, the
// sea, the water bodies (gpuocean's inland looks), and street life. Every field drives the running game (src/render/sky.ts, the lighting chain
// and the volumetric sky, the terrain's uniforms, gpuocean's parameters, StreetLife) and is saved as a change.
import * as THREE from 'three';
import { Btn } from '@sculptor/ui/controls';
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import { coalesce, settingsModule, type Field } from './settings';
import { WATER_GROUP, waterView } from './water';
import type { SkyPresetName } from '../../sky/vendor/presets';
import { PRESETS as SKY_PRESETS } from '../../sky/vendor/presets';
import { sunDirection } from '../vendor/atmosphere/sunPosition';
import { SPEC as OCEAN_SPEC, type SpecItem } from '../../render/gpuocean/vendor/spec';

const deg = THREE.MathUtils.radToDeg, rad = THREE.MathUtils.degToRad;
const hex = (c: THREE.Color) => '#' + c.getHexString();

// ------------------------------------------------------------------ sky
/** the sun's direction now, as compass bearing and height (degrees) */
function sunAngles(): { az: number; el: number } {
  const h = host();
  const d = (h.lighting?.sun ?? h.sky.sun).position.clone().normalize();
  return { az: (deg(Math.atan2(d.x, -d.z)) + 360) % 360, el: deg(Math.asin(THREE.MathUtils.clamp(d.y, -1, 1))) };
}

let sunWant = { az: 0, el: 45 };
const applySun = coalesce(() => {
  const h = host(), { az, el } = sunWant;
  if (h.lighting) { h.lighting.setSunAngles(az, el); return; }
  const a = rad(az), e = rad(el);
  h.sky.setSunDirection(new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e)));
}, 100);

/** the volumetric sky's day look, re-baked (its weather map and colour table: one read-back) after the last change */
const cloudWant: Record<string, number> = {};
let lookWant: SkyPresetName | null = null;
/** the harmattan's dust in the sky (the weather): a thicker, whiter atmosphere */
let dustWant = 0;
const rebakeSky = coalesce(() => {
  const v = host().lighting?.vsky;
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

function cloudField(k: 'coverage' | 'density' | 'altitude' | 'windHeading' | 'windSpeed', label: string, min: number, max: number, step: number): Field {
  return {
    k, label, type: 'number', min, max, step, group: 'Clouds (volumetric sky)',
    get: () => {
      const st = host().lighting?.vsky?.system.state;
      if (!st) return undefined;
      return k === 'windHeading' ? st.cloud.wind.heading : k === 'windSpeed' ? st.cloud.wind.speed : st.cloud.shape[k];
    },
    set: (v) => {
      const vs = host().lighting?.vsky;
      const st = vs?.system.state;
      if (!vs || !st) return;
      // live: the library pushes its state into its uniforms every frame
      if (!vs.night) {
        if (k === 'windHeading') st.cloud.wind.heading = Number(v);
        else if (k === 'windSpeed') st.cloud.wind.speed = Number(v);
        else st.cloud.shape[k] = Number(v);
      }
      // (the cover dims the sun: src/render/weather.ts)
      if (k === 'coverage') host().weather().set({ cover: Number(v) });
      cloudWant[k] = Number(v);
      rebakeSky();
    },
  };
}

const LOOKS: { value: SkyPresetName; label: string }[] = [
  { value: 'partlyCloudy', label: 'Partly cloudy (the game\'s day)' }, { value: 'fluffy', label: 'Fluffy' },
  { value: 'hazy', label: 'Hazy (harmattan)' }, { value: 'stunningSunset', label: 'Sunset' },
  { value: 'thunderstorm', label: 'Thunderstorm' }, { value: 'stormyEvening', label: 'Stormy evening' }, { value: 'pixar', label: 'Storybook' },
];

function lookField(k: 'exposure' | 'sun' | 'hemi' | 'env', label: string, min: number, max: number, step: number): Field {
  return {
    k, label, type: 'number', min, max, step, group: 'Light',
    get: () => {
      const L = host().lighting;
      if (!L) return undefined;
      return k === 'exposure' ? L.look.day.grade.exposure : L.look.day[k];
    },
    set: (v) => {
      const L = host().lighting;
      if (!L) return;
      const d = L.look.day;
      L.look = { ...L.look, day: k === 'exposure' ? { ...d, grade: { ...d.grade, exposure: Number(v) } } : { ...d, [k]: Number(v) } };
      L.apply();
    },
  };
}

// ---- the time of day (flight-sim's axis: 0 midnight, 0.5 noon; its sun model, tilted for Accra's 5.6° N: the
// noon sun stands a little to the south). The sun follows it; with the sun more than 4° down the city goes to night.
const ACCRA_TILT = -THREE.MathUtils.degToRad(5.6);
let timeNow: number | null = null;
/** the time the sky shows now: what was set, else read off the game's sun (or midnight at night) */
function timeOfDayNow(): number {
  if (timeNow !== null) return timeNow;
  if (host().night()) return 0;
  const { az, el } = sunAngles();
  const cosH = THREE.MathUtils.clamp(Math.sin(rad(el)) / Math.cos(ACCRA_TILT), -1, 1);
  const H = Math.acos(cosH) * (az < 180 ? -1 : 1);
  return H / (Math.PI * 2) + 0.5;
}
const applyTime = coalesce(() => {
  const h = host(), t = timeNow ?? 0.36;
  const [x, y, z] = sunDirection(t, ACCRA_TILT, 0);
  const el = deg(Math.asin(THREE.MathUtils.clamp(y, -1, 1))), az = (deg(Math.atan2(x, -z)) + 360) % 360;
  const night = el < -4;
  if (h.night() !== night) h.setNight(night);
  if (!night) { sunWant = { az, el: Math.max(el, 2) }; applySun(); }
}, 60);

/** the night look's moon and stars (the volumetric sky's moonlit night, High and Ultra), re-applied when at night */
const nightWant: { phase?: number; moon?: number; stars?: number } = {};
const retuneNight = coalesce(() => {
  const v = host().lighting?.vsky;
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
function nightField(k: 'phase' | 'moon' | 'stars', label: string, min: number, max: number, step: number, group: string): Field {
  return {
    k, label, type: 'number', min, max, step, group,
    get: () => {
      const v = host().lighting?.vsky;
      if (!v) return undefined;
      const p = SKY_PRESETS[v.looks.night.preset];
      return nightWant[k] ?? (k === 'phase' ? p.time.moon.phase : k === 'moon' ? p.time.moon.intensity : p.nightSky.intensity);
    },
    set: (v) => { nightWant[k] = Number(v); retuneNight(); },
  };
}

/** The Sky, as flight-sim's: a group whose own row holds the time of day and the look, with the things a sky is made
 *  of under it (Kobina, 15 Oct 2026). Each is a row of the world's settings, saved under its own id; what the single
 *  Sky row saved before is taken from there (`movedFrom`). */
export const skyModule = () => settingsModule({
  view: (hidden) => { host().sky.mesh.visible = !hidden; },
  id: 'sky', kind: 'sky', name: 'Sky', title: 'Sky',
  fields: [
    {
      k: 'time', label: 'Time of day', type: 'time', group: 'Time',
      get: () => timeOfDayNow(), set: (v) => { timeNow = Number(v); applyTime(); },
    },
    {
      k: 'look', label: 'Look', type: 'choice', options: LOOKS, group: 'Look',
      get: () => host().lighting?.vsky?.looks.day.preset, set: (v) => { lookWant = v as SkyPresetName; rebakeSky(); },
    },
  ],
  note: () => 'The sun follows the time of day (the N key still switches night); its rows below set the light, the clouds, the moon and the stars.',
});

export const sunModule = () => settingsModule({
  id: 'sun', kind: 'sky', name: 'Sun', title: 'Sun', parentId: 'sky', movedFrom: 'sky', icon: 'light',
  fields: [
    {
      k: 'sunAz', label: 'Sun bearing (° from north)', type: 'number', min: 0, max: 360, step: 1, group: 'Sun',
      get: () => sunAngles().az, set: (v, d) => { sunWant = { az: Number(v), el: Number(d.sunEl ?? sunAngles().el) }; applySun(); },
    },
    {
      k: 'sunEl', label: 'Sun height (°)', type: 'number', min: 2, max: 90, step: 0.5, group: 'Sun',
      get: () => sunAngles().el, set: (v, d) => { sunWant = { az: Number(d.sunAz ?? sunAngles().az), el: Number(v) }; applySun(); },
    },
    lookField('sun', 'Sunlight ×', 0.5, 6, 0.05),
  ],
  note: () => 'The time of day (on Sky) moves the sun; these set it by hand.',
});

export const skyBackdropModule = () => settingsModule({
  id: 'skyBackdrop', kind: 'sky', name: 'Sky backdrop', title: 'Sky backdrop', parentId: 'sky', movedFrom: 'sky',
  fields: [
    {
      k: 'haze', label: 'Haze distance (km)', type: 'number', min: 4000, max: 120000, step: 500, scale: 0.001, group: 'Air',
      get: () => host().shared.uHaze.value, set: (v) => { host().shared.uHaze.value = Number(v); },
    },
    lookField('exposure', 'Exposure', 0.2, 1.6, 0.01),
    lookField('hemi', 'Sky fill ×', 0.1, 2, 0.05),
    lookField('env', 'Reflections ×', 0.2, 2, 0.05),
  ],
  note: () => (host().lighting ? '' : 'Low and Medium light the city without the lighting chain: exposure and the light multipliers are High and Ultra only.'),
});

export const cloudsModule = () => settingsModule({
  id: 'clouds', kind: 'sky', name: 'Clouds', title: 'Clouds', parentId: 'sky', movedFrom: 'sky', icon: 'clouds',
  fields: [
    cloudField('coverage', 'Cloud cover', 0, 1, 0.01),
    cloudField('density', 'Cloud density', 0.005, 0.3, 0.005),
    cloudField('altitude', 'Cloud base (m)', 300, 4000, 10),
    cloudField('windHeading', 'Wind from (°)', 0, 360, 1),
    cloudField('windSpeed', 'Wind speed (m/s)', 0, 40, 0.5),
  ],
  note: () => (host().lighting?.vsky ? 'The clouds move live; their colours and the haze follow when you let go.' : 'This preset draws the plain sky dome: no volumetric clouds (High and Ultra have them).'),
});

// ------------------------------------------------------------------ weather
/** the weathers Accra has: each its rain, dust, wind, lightning and how much of the sky is cloud */
const WEATHERS: Record<string, { label: string; rain: number; dust: number; wind: number; lightning: boolean; cover: number; look: SkyPresetName }> = {
  clear: { label: 'Clear', rain: 0, dust: 0, wind: 3, lightning: false, cover: 0.3, look: 'partlyCloudy' },
  harmattan: { label: 'Harmattan (dust, December to February)', rain: 0, dust: 0.75, wind: 5, lightning: false, cover: 0.08, look: 'hazy' },
  overcast: { label: 'Overcast', rain: 0, dust: 0, wind: 4, lightning: false, cover: 0.88, look: 'partlyCloudy' },
  rain: { label: 'Rain', rain: 0.55, dust: 0, wind: 6, lightning: false, cover: 0.93, look: 'stormyEvening' },
  storm: { label: 'Thunderstorm', rain: 1, dust: 0, wind: 12, lightning: true, cover: 0.98, look: 'thunderstorm' },
};

function weatherField(k: 'rain' | 'dust' | 'wind' | 'windFrom', label: string, min: number, max: number, step: number): Field {
  return {
    k, label, type: 'number', min, max, step, group: 'Weather', get: () => host().weather().state[k],
    set: (v) => {
      host().weather().set({ [k]: Number(v) });
      // (the dust is in the sky too: its atmosphere thicker and whiter, baked again)
      if (k === 'dust' && Number(v) !== dustWant) { dustWant = Number(v); rebakeSky(); }
    },
  };
}

export const weatherModule = () => settingsModule({
  id: 'weather', kind: 'weather', name: 'Weather', title: 'Weather', parentId: 'sky', icon: 'weather',
  fields: [
    {
      k: 'preset', label: 'Weather', type: 'choice', group: 'Weather', options: Object.entries(WEATHERS).map(([value, w]) => ({ value, label: w.label })),
      get: () => 'clear',
      set: (v, d) => {
        // a weather sets the row's own numbers and the clouds' cover (both rows then keep them)
        const w = WEATHERS[String(v)] ?? WEATHERS.clear, s = useEditor.getState();
        // (its cover dims the sun on every preset, the volumetric clouds or none)
        host().weather().set({ cover: w.cover });
        if (d.rain === w.rain && d.dust === w.dust && d.wind === w.wind && d.lightning === w.lightning) return;
        queueMicrotask(() => {
          const st = useEditor.getState(), me = st.entities.weather, cl = st.entities.clouds, sky = st.entities.sky;
          if (me) st.updateEntity('weather', { data: { ...me.data, preset: String(v), rain: w.rain, dust: w.dust, wind: w.wind, lightning: w.lightning } });
          // (the sky's look, Kobina's presets, and its cover: High and Ultra's volumetric sky)
          if (host().lighting?.vsky) {
            if (sky) st.updateEntity('sky', { data: { ...sky.data, look: w.look } });
            if (cl) st.updateEntity('clouds', { data: { ...cl.data, coverage: w.cover } });
          }
        });
        void s;
      },
    },
    weatherField('rain', 'Rain', 0, 1, 0.01),
    weatherField('dust', 'Harmattan dust', 0, 1, 0.01),
    weatherField('wind', 'Wind (m/s)', 0, 25, 0.5),
    weatherField('windFrom', 'Wind from (°)', 0, 360, 1),
    { k: 'lightning', label: 'Lightning (in rain)', type: 'bool', group: 'Weather', get: () => host().weather().state.lightning, set: (v) => host().weather().set({ lightning: !!v }) },
  ],
  note: () => 'Rain falls round the camera (as many drops as the preset allows) and the city gets wet, drying over minutes when it stops; harmattan dust draws the haze in and colours it; lightning flashes in a storm. The clouds\' cover changes with the weather (High and Ultra).',
});

export const moonModule = () => settingsModule({
  id: 'moon', kind: 'sky', name: 'Moon', title: 'Moon', parentId: 'sky', icon: 'moon',
  fields: [
    nightField('phase', 'Phase', 0, 1, 0.01, 'Moon'),
    nightField('moon', 'Moonlight', 0, 4, 0.05, 'Moon'),
  ],
  note: () => (host().lighting?.vsky ? 'The night look\'s moon: it rises opposite the sun.' : 'The moon is the volumetric sky\'s (High and Ultra).'),
});

export const starsModule = () => settingsModule({
  id: 'stars', kind: 'sky', name: 'Stars', title: 'Stars', parentId: 'sky', icon: 'stars',
  fields: [nightField('stars', 'Star brightness', 0, 4, 0.05, 'Stars')],
  note: () => (host().lighting?.vsky ? 'The night look\'s stars.' : 'The stars are the volumetric sky\'s (High and Ultra).'),
});

// ------------------------------------------------------------------ ground
function terrainU<K extends 'uRelief' | 'uMacSat' | 'uMacBG' | 'uCarpetH' | 'uSplatFar' | 'uSplatNear'>(k: K, label: string, min: number, max: number, step: number, group = 'Ground'): Field {
  return {
    k, label, type: 'number', min, max, step, group,
    get: () => host().terrainR()?.u[k].value, set: (v) => { const t = host().terrainR(); if (t) t.u[k].value = Number(v); },
  };
}

export const groundModule = () => settingsModule({
  view: (hidden) => host().setTerrain({ terrainVisible: !hidden }),
  id: 'ground', kind: 'terrain', name: 'Ground', title: 'Ground',
  fields: [
    terrainU('uRelief', 'Relief (light on slopes)', 0, 4, 0.05),
    terrainU('uMacSat', 'Colour saturation', 0, 2.5, 0.01),
    {
      k: 'warm', label: 'Colour balance', type: 'color', group: 'Ground',
      get: () => { const t = host().terrainR(); return t ? hex(new THREE.Color(...(t.u.uMacWarm.value.toArray() as [number, number, number]))) : undefined; },
      set: (v) => { const t = host().terrainR(); if (t) { const c = new THREE.Color(String(v)); t.u.uMacWarm.value.set(c.r, c.g, c.b); } },
    },
    terrainU('uMacBG', 'Blue held under green (roofs)', 0.3, 1.2, 0.01),
    terrainU('uCarpetH', 'Built-up carpet height (m)', 0, 12, 0.1, 'Far city'),
    terrainU('uSplatNear', 'Ground blend distance (m)', 30, 600, 5, 'Textures'),
    terrainU('uSplatFar', 'Ground texture distance (m)', 100, 3000, 10, 'Textures'),
    {
      k: 'env', label: 'Sky reflections', type: 'number', min: 0, max: 2, step: 0.02, group: 'Ground',
      get: () => host().terrainR()?.material.envMapIntensity, set: (v) => { const t = host().terrainR(); if (t) t.material.envMapIntensity = Number(v); },
    },
  ],
  note: () => 'The ground is the terrain and its photographed colour; the ground classes and the textures come from the data.',
});

// ------------------------------------------------------------------ water
// gpuocean's own panel (its src/ui.js SPEC, cut out as it is: render/gpuocean/vendor/spec.js), group by group, for the
// water: its waves, ripples, the surface seen from above (s), the water seen from under it (uw), both, its foam and its
// debug switches. Not its scene, sky and clouds groups: the sky is the game's.
const WATER_GROUPS: Record<string, string> = {
  waves: 'Waves', ripples: 'Ripples', 'surface (s)': 'Above the water', 'underwater (uw)': 'Under the water',
  'both (b)': 'Above and under', foam: 'Foam', debug: 'Debug',
};
/** a label as gpuocean's panel shows it, made readable ("uwCaustics" -> "Uw caustics" -> its own label "caustics") */
const specLabel = (it: SpecItem) => {
  const l = it.label ?? it.id.replace(/([A-Z])/g, ' $1').toLowerCase();
  return l[0].toUpperCase() + l.slice(1);
};
/** fields over a params object for gpuocean's water groups; `key` names the setting, `filter` drops items */
function oceanFields(params: () => Record<string, unknown> | undefined, group: (g: string) => string, key: (id: string) => string,
  filter: (it: SpecItem) => boolean = () => true): Field[] {
  const out: Field[] = [];
  for (const g of OCEAN_SPEC) {
    const name = WATER_GROUPS[g.group];
    if (!name) continue;
    for (const it of g.items) {
      if (it.skipParam || !filter(it)) continue;
      const id = it.id, k = key(id), grp = group(name);
      if (it.type === 'select') {
        out.push({ k, label: specLabel(it), type: 'choice', group: grp, options: (it.options ?? []).map((o) => ({ value: o, label: o })),
          get: () => params()?.[id] as string | undefined, set: (v) => { const p = params(); if (p) p[id] = String(v); } });
      } else if (it.type === 'check') {
        out.push({ k, label: specLabel(it), type: 'bool', group: grp,
          get: () => { const p = params(); return p ? p[id] === true : undefined; }, set: (v) => { const p = params(); if (p) p[id] = v === true; } });
      } else {
        out.push({ k, label: specLabel(it), type: 'number', min: it.min, max: it.max, step: it.step, group: grp,
          get: () => params()?.[id] as number | undefined, set: (v) => { const p = params(); if (p) p[id] = Number(v); } });
      }
    }
  }
  return out;
}

export const seaModule = () => settingsModule({
  view: (hidden) => host().setTerrain({ seaVisible: !hidden }),
  id: 'sea', kind: 'water', name: 'Sea', title: 'Sea', openGroups: ['Sea'],
  fields: [
    { k: 'on', label: 'Drawn', type: 'bool', group: 'Sea', get: () => host().gpuSea()?.on, set: (v) => { const g = host().gpuSea(); if (g) g.on = v === true; } },
    { k: 'gain', label: 'Brightness by day', type: 'number', min: 0.2, max: 4, step: 0.02, group: 'Sea', get: () => host().gpuSea()?.gain, set: (v) => { const g = host().gpuSea(); if (g) g.gain = Number(v); } },
    { k: 'nightGain', label: 'Brightness at night (share)', type: 'number', min: 0, max: 1.5, step: 0.01, group: 'Sea', get: () => host().gpuSea()?.nightGain, set: (v) => { const g = host().gpuSea(); if (g) g.nightGain = Number(v); } },
    // (gpuocean's panel, as it is: its waves, ripples, above and under the water, foam, debug)
    ...oceanFields(() => host().gpuSea()?.ocean.params as Record<string, unknown> | undefined, (g) => g, (id) => id),
    {
      k: 'plane', label: 'Colour (plain sea)', type: 'color', group: 'Plain sea',
      get: () => (host().gpuSea() ? undefined : hex((host().seaPlane().material as THREE.MeshStandardMaterial).color)),
      set: (v) => { (host().seaPlane().material as THREE.MeshStandardMaterial).color.set(String(v)); },
    },
  ],
  note: () => (host().gpuSea() ? 'gpuocean on WebGPU draws this sea.' : 'This browser or preset draws the plain sea: gpuocean needs WebGPU and the lighting chain (High, Ultra).'),
});

type InlandLook = 'lake' | 'river' | 'lagoon';
/** the Water bodies group (src/editor/modules/water.tsx files the bodies in it): its eye shows or hides all the inland
 *  water, and its Properties are gpuocean's inland looks (they were the Inland water row's: taken from there) */
export const inlandModule = () => settingsModule({
  view: (hidden) => waterView(hidden),
  id: WATER_GROUP, kind: 'water', group: true, name: 'Water bodies', title: 'Water bodies', movedFrom: 'inland', openGroups: ['Look'],
  fields: [
    {
      k: 'pin', label: 'Look', type: 'choice', group: 'Look',
      options: [{ value: '', label: 'by the water in view' }, { value: 'lake', label: 'lake' }, { value: 'river', label: 'river' }, { value: 'lagoon', label: 'lagoon' }],
      get: () => { const i = host().gpuSea()?.inland; return i ? i.looks.pin ?? '' : undefined; },
      set: (v) => { const i = host().gpuSea()?.inland; if (i) i.looks.pin = (v || null) as InlandLook | null; },
    },
    // (gpuocean's panel again, for each look: its numbers; the look worn takes them at once)
    ...(['lagoon', 'lake', 'river'] as const).flatMap((look) => oceanFields(
      () => host().gpuSea()?.inland?.looks.table[look] as Record<string, unknown> | undefined,
      (g) => `${look[0].toUpperCase()}${look.slice(1)}s · ${g.toLowerCase()}`, (id) => `${look}.${id}`, (it) => !it.type)),
  ],
  note: () => (host().gpuSea()?.inland ? `The eye shows or hides all the inland water; each body's eye, its own. The lagoons (Korle, Sakumono, the Densu delta), the Weija reservoir and the rivers: one look each. The water in view wears the ${host().gpuSea()!.inland!.looks.look} look now: its group's numbers change it (the others, when the camera is over theirs, or with Look set to them).`
    : "The eye shows or hides all the inland water; each body's eye, its own. gpuocean draws the inland water on High and Ultra with WebGPU; here the terrain paints it, under a flat surface at each body's level."),
});

// ------------------------------------------------------------------ street life
function hideField(k: string, label: string, prefixes: string[]): Field {
  return {
    k, label, type: 'bool', group: 'Shown',
    get: () => (host().life() ? true : undefined),
    set: (v) => { const l = host().life(); if (l) for (const p of prefixes) l.hide(p, v !== true); },
  };
}

function densityField(k: 'traffic' | 'people' | 'birds', label: string): Field {
  return {
    k, label, type: 'number', min: 0, max: 2, step: 0.05, group: 'How many (on reload)',
    get: () => (host().q.traffic + host().q.people + host().q.birds > 0 ? 1 : undefined),
    set: () => { /* read by main.ts when street life starts */ },
  };
}

// ------------------------------------------------------------------ sound
/** the game's sound as a whole (src/sound/ambience.ts): on or off (the eye too), its level, the city's own */
export const ambienceModule = () => settingsModule({
  view: (hidden) => host().ambience?.setMuted(hidden),
  id: 'ambience', kind: 'sound', name: 'Sound', title: 'Sound',
  fields: [
    { k: 'on', label: 'Sound', type: 'bool', group: 'Sound', get: () => (host().ambience ? !host().ambience!.isMuted : undefined), set: (v) => host().ambience?.setMuted(v !== true) },
    { k: 'volume', label: 'Volume', type: 'number', min: 0, max: 1.5, step: 0.01, group: 'Sound', get: () => host().ambience?.level, set: (v) => host().ambience?.setVolume(Number(v)) },
    { k: 'city', label: "The city's own (surf, traffic, markets)", type: 'bool', group: 'Sound', get: () => host().ambience?.cityOn, set: (v) => host().ambience?.setCity(v === true) },
  ],
  note: () => (host().ambience
    ? `The surf from the nearest sea, the traffic from the nearest main road (quieter at night), the markets' crowds by day; the sounds placed with the Sound tool; the weather's rain, wind and thunder. The loudest ${host().q.sounds} at once. It starts on the first click or key.`
    : 'No sound on this preset (Quality.sounds 0).'),
});

export const lifeModule = () => settingsModule({
  view: (hidden) => host().life()?.setEnabled(!hidden),
  id: 'life', kind: 'streetlife', name: 'Street life', title: 'Street life',
  fields: [
    { k: 'enabled', label: 'Street life', type: 'bool', group: 'Shown', get: () => (host().life() ? true : undefined), set: (v) => host().life()?.setEnabled(v === true) },
    hideField('vehicles', 'Vehicles', ['veh']),
    hideField('people', 'People', ['ped']),
    hideField('dogs', 'Dogs', ['dog']),
    hideField('birds', 'Birds', ['bird']),
    densityField('traffic', 'Vehicles ×'),
    densityField('people', 'People ×'),
    densityField('birds', 'Birds ×'),
  ],
  note: () => 'Vehicles, people, dogs and birds are simulated round the camera (the Rust simulation in its worker). How many is fixed when it starts: save, then Reload here.',
  extra: () => <div className="btn-row"><Btn onClick={() => host().reloadHere(() => {})}>Reload here</Btn></div>,
});
