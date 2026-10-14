// The world's settings, each a row in Layers with its fields in Properties: the sky and its light, the ground, the
// sea, the inland water, and street life. Every field drives the running game (src/render/sky.ts, the lighting chain
// and the volumetric sky, the terrain's uniforms, gpuocean's parameters, StreetLife) and is saved as a change.
import * as THREE from 'three';
import { Btn } from '@sculptor/ui/controls';
import { host } from '../host';
import { coalesce, settingsModule, type Field } from './settings';
import type { SkyPresetName } from '../../sky/vendor/presets';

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
const rebakeSky = coalesce(() => {
  const v = host().lighting?.vsky;
  if (!v) return;
  const want = { ...cloudWant };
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

export const skyModule = () => settingsModule({
  view: (hidden) => { host().sky.mesh.visible = !hidden; },
  id: 'sky', kind: 'sky', name: 'Sky', title: 'Sky',
  fields: [
    { k: 'night', label: 'Night', type: 'bool', group: 'Time', get: () => host().night(), set: (v) => { if (host().night() !== v) host().setNight(v === true); } },
    {
      k: 'sunAz', label: 'Sun bearing (° from north)', type: 'number', min: 0, max: 360, step: 1, group: 'Time',
      get: () => sunAngles().az, set: (v, d) => { sunWant = { az: Number(v), el: Number(d.sunEl ?? sunAngles().el) }; applySun(); },
    },
    {
      k: 'sunEl', label: 'Sun height (°)', type: 'number', min: 2, max: 90, step: 0.5, group: 'Time',
      get: () => sunAngles().el, set: (v, d) => { sunWant = { az: Number(d.sunAz ?? sunAngles().az), el: Number(v) }; applySun(); },
    },
    {
      k: 'haze', label: 'Haze distance (km)', type: 'number', min: 4000, max: 120000, step: 500, scale: 0.001, group: 'Air',
      get: () => host().shared.uHaze.value, set: (v) => { host().shared.uHaze.value = Number(v); },
    },
    lookField('exposure', 'Exposure', 0.2, 1.6, 0.01),
    lookField('sun', 'Sunlight ×', 0.5, 6, 0.05),
    lookField('hemi', 'Sky fill ×', 0.1, 2, 0.05),
    lookField('env', 'Reflections ×', 0.2, 2, 0.05),
    {
      k: 'look', label: 'Look', type: 'choice', options: LOOKS, group: 'Clouds (volumetric sky)',
      get: () => host().lighting?.vsky?.looks.day.preset, set: (v) => { lookWant = v as SkyPresetName; rebakeSky(); },
    },
    cloudField('coverage', 'Cloud cover', 0, 1, 0.01),
    cloudField('density', 'Cloud density', 0.005, 0.3, 0.005),
    cloudField('altitude', 'Cloud base (m)', 300, 4000, 10),
    cloudField('windHeading', 'Wind from (°)', 0, 360, 1),
    cloudField('windSpeed', 'Wind speed (m/s)', 0, 40, 0.5),
  ],
  note: () => (host().lighting
    ? host().lighting?.vsky ? 'The clouds move live; their colours and the haze follow when you let go.' : 'This preset draws the plain sky dome: no volumetric clouds.'
    : 'Low and Medium light the city without the lighting chain: exposure and the light multipliers are High and Ultra only.'),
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
type OceanKey = 'wavelength' | 'amplitude' | 'choppiness' | 'waveDir' | 'spread' | 'foam' | 'sTurbidity' | 'chlorophyll';
function oceanField(k: OceanKey, label: string, min: number, max: number, step: number): Field {
  return {
    k, label, type: 'number', min, max, step, group: 'Waves and water (gpuocean)',
    get: () => host().gpuSea()?.ocean.params[k] as number | undefined,
    set: (v) => { const g = host().gpuSea(); if (g) (g.ocean.params[k] as number) = Number(v); },
  };
}

export const seaModule = () => settingsModule({
  view: (hidden) => host().setTerrain({ seaVisible: !hidden }),
  id: 'sea', kind: 'water', name: 'Sea', title: 'Sea',
  fields: [
    { k: 'on', label: 'Drawn', type: 'bool', group: 'Sea', get: () => host().gpuSea()?.on, set: (v) => { const g = host().gpuSea(); if (g) g.on = v === true; } },
    { k: 'gain', label: 'Brightness by day', type: 'number', min: 0.2, max: 4, step: 0.02, group: 'Sea', get: () => host().gpuSea()?.gain, set: (v) => { const g = host().gpuSea(); if (g) g.gain = Number(v); } },
    { k: 'nightGain', label: 'Brightness at night (share)', type: 'number', min: 0, max: 1.5, step: 0.01, group: 'Sea', get: () => host().gpuSea()?.nightGain, set: (v) => { const g = host().gpuSea(); if (g) g.nightGain = Number(v); } },
    oceanField('wavelength', 'Wavelength (m)', 4, 120, 0.5),
    oceanField('amplitude', 'Wave height', 0.02, 2, 0.01),
    oceanField('choppiness', 'Choppiness', 0, 3, 0.05),
    oceanField('waveDir', 'Waves from (°)', -180, 180, 1),
    oceanField('spread', 'Spread (°)', 0, 90, 1),
    oceanField('foam', 'Foam', 0, 2, 0.02),
    oceanField('sTurbidity', 'Turbidity', 0, 1, 0.01),
    oceanField('chlorophyll', 'Chlorophyll (green)', 0, 2, 0.02),
    {
      k: 'plane', label: 'Colour (plain sea)', type: 'color', group: 'Plain sea',
      get: () => (host().gpuSea() ? undefined : hex((host().seaPlane().material as THREE.MeshStandardMaterial).color)),
      set: (v) => { (host().seaPlane().material as THREE.MeshStandardMaterial).color.set(String(v)); },
    },
  ],
  note: () => (host().gpuSea() ? 'gpuocean on WebGPU draws this sea.' : 'This browser or preset draws the plain sea: gpuocean needs WebGPU and the lighting chain (High, Ultra).'),
});

type InlandLook = 'lake' | 'river' | 'lagoon';
function inlandField(look: InlandLook, k: 'wavelength' | 'amplitude' | 'sTurbidity' | 'chlorophyll' | 'foam', label: string, min: number, max: number, step: number): Field {
  const name = look[0].toUpperCase() + look.slice(1) + 's';
  return {
    k: `${look}.${k}`, label, type: 'number', min, max, step, group: name,
    get: () => host().gpuSea()?.inland?.looks.table[look][k] as number | undefined,
    set: (v) => { const i = host().gpuSea()?.inland; if (i) (i.looks.table[look][k] as number) = Number(v); },
  };
}

export const inlandModule = () => settingsModule({
  view: (hidden) => { const w = host().gpuSea()?.inland; if (w) w.on = !hidden; },
  id: 'inland', kind: 'water', name: 'Inland water', title: 'Inland water',
  fields: [
    { k: 'on', label: 'Drawn (off: the terrain paints it)', type: 'bool', group: 'Inland water', get: () => host().gpuSea()?.inland?.on, set: (v) => { const i = host().gpuSea()?.inland; if (i) i.on = v === true; } },
    {
      k: 'pin', label: 'Look', type: 'choice', group: 'Inland water',
      options: [{ value: '', label: 'by the water in view' }, { value: 'lake', label: 'lake' }, { value: 'river', label: 'river' }, { value: 'lagoon', label: 'lagoon' }],
      get: () => { const i = host().gpuSea()?.inland; return i ? i.looks.pin ?? '' : undefined; },
      set: (v) => { const i = host().gpuSea()?.inland; if (i) i.looks.pin = (v || null) as InlandLook | null; },
    },
    ...(['lagoon', 'lake', 'river'] as const).flatMap((look) => [
      inlandField(look, 'wavelength', 'Wavelength (m)', 1, 40, 0.25),
      inlandField(look, 'amplitude', 'Wave height', 0.005, 0.6, 0.005),
      inlandField(look, 'sTurbidity', 'Turbidity', 0, 1, 0.01),
      inlandField(look, 'chlorophyll', 'Chlorophyll (green)', 0, 2, 0.02),
      inlandField(look, 'foam', 'Foam', 0, 2, 0.02),
    ]),
  ],
  note: () => (host().gpuSea()?.inland ? 'The lagoons (Korle, Sakumono, the Densu delta), the Weija reservoir and the rivers: one look each.'
    : 'gpuocean draws the inland water on High and Ultra with WebGPU; here the terrain paints it.'),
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
