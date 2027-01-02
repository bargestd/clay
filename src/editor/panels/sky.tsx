// The Sky's row and its parts' (Sun, Sky backdrop, Clouds, Weather, Moon, Stars), flight-sim's Sky group (Kobina, 15
// Oct 2026): each a settings row (src/editor/modules/settings.tsx), its fields driving the running game (src/render/
// sky.ts, the lighting chain and the volumetric sky). One file: the rows share what they ask the sky for.
import { useEffect, useState, type ReactNode } from 'react';
import { useEditor } from '@sculptor/state/store';
import type { SettingValue } from '../../data/worldEdits';
import { game } from '../game';
import { add, goLine, listScriptsOnce, useScripts } from '../scripts/play';
import { openScripts } from '../scripts/Scripts';
import { starterText } from '../scripts/starters';
import { button, buttons, custom, note, type Items } from '../ui/panel/items';
import { setDataStep } from '../ui/props';
import { host } from '../host';
import type { Field, SettingsSpec } from '../modules/settings';
import type { SkyPresetName } from '../../sky/vendor/presets';
import { SKY, WEATHERS, skyIs } from '../../render/skyLook';

// (what each does is the engine's, src/render/skyLook.ts: a game without the editor sets the same)
skyIs(host);

const cloudField = (k: keyof typeof SKY.clouds, label: string, min: number, max: number, step: number): Field =>
  ({ k, label, type: 'number', min, max, step, group: 'Clouds (volumetric sky)', when: oursOn, ...SKY.clouds[k] });

const LOOKS: { value: SkyPresetName; label: string }[] = [
  { value: 'partlyCloudy', label: 'Partly cloudy (the game\'s day)' }, { value: 'fluffy', label: 'Fluffy' },
  { value: 'hazy', label: 'Hazy (harmattan)' }, { value: 'stunningSunset', label: 'Sunset' },
  { value: 'thunderstorm', label: 'Thunderstorm' }, { value: 'stormyEvening', label: 'Stormy evening' }, { value: 'pixar', label: 'Storybook' },
];

const lookField = (row: 'sun' | 'skyBackdrop', k: 'exposure' | 'sun' | 'hemi' | 'env', label: string, min: number, max: number, step: number): Field =>
  ({ k, label, type: 'number', min, max, step, group: 'Light', ...(SKY[row] as Record<string, typeof SKY.sun.sun>)[k] });

const nightField = (k: 'phase' | 'moon' | 'stars', label: string, min: number, max: number, step: number, group: string): Field =>
  ({ k, label, type: 'number', min, max, step, group, ...(k === 'stars' ? SKY.stars.stars : SKY.moon[k]) });

/** The Sky, as flight-sim's: a group whose own row holds the time of day and the look, with the things a sky is made
 *  of under it (Kobina, 15 Oct 2026). Each is a row of the world's settings, saved under its own id; what the single
 *  Sky row saved before is taken from there (`movedFrom`). */
export const skyRow = (): SettingsSpec => ({
  view: (hidden) => { host().sky.mesh.visible = !hidden; },
  id: 'sky', kind: 'sky', name: 'Sky', title: 'Sky',
  fields: [
    {
      k: 'time', label: 'Time of day', type: 'time', group: 'Time',
      ...SKY.sky.time,
    },
    {
      k: 'look', label: 'Look', type: 'choice', options: LOOKS, group: 'Look',
      ...SKY.sky.look,
    },
  ],
  note: () => 'The sun follows the time of day (the N key still switches night); its rows below set the light, the clouds, the moon and the stars.',
});

export const sunRow = (): SettingsSpec => ({
  id: 'sun', kind: 'sky', name: 'Sun', title: 'Sun', parentId: 'sky', movedFrom: 'sky', icon: 'light',
  fields: [
    {
      k: 'sunAz', label: 'Sun bearing (° from north)', type: 'number', min: 0, max: 360, step: 1, group: 'Sun',
      ...SKY.sun.sunAz,
    },
    {
      k: 'sunEl', label: 'Sun height (°)', type: 'number', min: 2, max: 90, step: 0.5, group: 'Sun',
      ...SKY.sun.sunEl,
    },
    lookField('sun', 'sun', 'Sunlight ×', 0.5, 6, 0.05),
  ],
  note: () => 'The time of day (on Sky) moves the sun; these set it by hand.',
});

export const skyBackdropRow = (): SettingsSpec => ({
  id: 'skyBackdrop', kind: 'sky', name: 'Sky backdrop', title: 'Sky backdrop', parentId: 'sky', movedFrom: 'sky',
  fields: [
    {
      k: 'haze', label: 'Haze distance (km)', type: 'number', min: 4000, max: 120000, step: 500, scale: 0.001, group: 'Air',
      ...SKY.skyBackdrop.haze,
    },
    lookField('skyBackdrop', 'exposure', 'Exposure', 0.2, 1.6, 0.01),
    lookField('skyBackdrop', 'hemi', 'Sky fill ×', 0.1, 2, 0.05),
    lookField('skyBackdrop', 'env', 'Reflections ×', 0.2, 2, 0.05),
  ],
  note: () => (host().lighting ? '' : 'Low and Medium are lit without the lighting chain: exposure and the light multipliers are High and Ultra only.'),
});

/** the clouds of the world's own door (src/systems/clouds), where it has one */
const doorNow = () => host().clouds?.()?.door ?? null, oursOn = (): boolean => { const d = doorNow(); return !d || d.asked === '' || d.asked === 'clay'; };
/** what can be set for the clouds picked, as their script says */
function ownFields(): Field[] {
  const d = doorNow(), s = d?.get(d.asked); if (!d || !s) return [];
  return Object.entries(s.props).filter(([, p]) => p.type !== 'thing').map(([k, p]): Field => {
    const at = Number(p.start);
    return { k: `${s.id}.${k}`, label: `${p.label ?? k[0].toUpperCase() + k.slice(1)}${p.unit ? ` (${p.unit})` : ''}`, hint: p.hint, group: s.name, type: p.type === 'yes' ? 'bool' : p.type as 'number', min: p.min ?? Math.min(0, at * 4), max: p.max ?? Math.max(1, at * 4), step: p.step ?? 0.01,
      options: p.list?.map((value) => ({ value, label: value })), get: () => p.start as SettingValue, set() { /* taken with the rest: laid */ } };
  });
}
function CloudsPicked(): ReactNode {
  const d = doorNow(), [, tick] = useState(0);
  useEffect(() => { if (!d) return; const off = d.on(() => tick((n) => n + 1)); void d.find(); return off; }, [d]);
  return null;
}
/** whose clouds they are, and what is wrong with them where they cannot be drawn */
function whose(): Items {
  const d = doorNow(); if (!d) return [];
  const s = d.get(d.asked), file = d.asked.includes(':') ? d.asked.split(':')[0] : '', { bad } = d;
  return [
    custom('door', () => <CloudsPicked />),
    bad && note(`${bad.file ? `${bad.file}${bad.line ? `, line ${bad.line}` : ''}: ` : ''}${bad.text}`, { tone: 'warn' }),
    s?.about && note(s.about, { inline: true }),
    buttons(!!file && button('Open the script', () => { openScripts(file); if (bad?.line) void goLine(file, bad.line); }), button('New clouds', () => void newClouds())),
  ];
}
/** clouds to start from, in a script of their own, and picked */
async function newClouds(): Promise<void> {
  await listScriptsOnce();
  const files = useScripts.getState().files; let n = 1; while (files.includes(n > 1 ? `clouds-${n}.js` : 'clouds.js')) n++;
  const file = n > 1 ? `clouds-${n}.js` : 'clouds.js';
  await add(file, starterText('clouds', ''));
  // (the sky is what is looked at now: the script is a click away)
  if (useScripts.getState().files.includes(file)) { setDataStep('clouds', 'system', `${file}:puffs`, 'New clouds'); useEditor.getState().setStatus(`${file} draws the clouds now`); }
}

export const cloudsRow = (): SettingsSpec => ({
  id: 'clouds', kind: 'sky', name: 'Clouds', title: 'Clouds', parentId: 'sky', movedFrom: 'sky', icon: 'clouds',
  fields: [
    ...(host().clouds?.() ? [{ k: 'system', label: 'Clouds', type: 'choice', group: 'Which', get options() { return doorNow()!.list.map((s) => ({ value: s.id, label: s.file ? `${s.name} · ${s.file}` : s.name })); }, get: () => 'clay', set() { /* laid */ } } satisfies Field] : []),
    cloudField('coverage', 'Cloud cover', 0, 1, 0.01),
    cloudField('density', 'Cloud density', 0.005, 0.3, 0.005),
    cloudField('altitude', 'Cloud base (m)', 300, 4000, 10),
    cloudField('windHeading', 'Wind from (°)', 0, 360, 1),
    cloudField('windSpeed', 'Wind speed (m/s)', 0, 40, 0.5),
  ],
  more: ownFields, laid: (d) => { const at = doorNow(); if (at) void at.lay(d); }, items: whose,
  note: () => (!oursOn() ? 'Clouds of the project’s own, drawn on every preset. What is set for each is kept when another is picked.' : host().lighting?.vsky ? 'The clouds move live; their colours and the haze follow when you let go.' : 'This preset draws the plain sky dome: no volumetric clouds (High and Ultra have them).'),
});

// ------------------------------------------------------------------ weather
const weatherField = (k: 'rain' | 'dust' | 'wind' | 'windFrom', label: string, min: number, max: number, step: number): Field =>
  ({ k, label, type: 'number', min, max, step, group: 'Weather', ...SKY.weather[k] });

export const weatherRow = (): SettingsSpec => ({
  id: 'weather', kind: 'weather', name: 'Weather', title: 'Weather', parentId: 'sky', icon: 'weather',
  fields: [
    {
      k: 'preset', label: 'Weather', type: 'choice', group: 'Weather', options: Object.entries(WEATHERS).map(([value, w]) => ({ value, label: w.label })),
      get: SKY.weather.preset.get,
      set: (v, d) => {
        // a weather sets the row's own numbers and the clouds' cover (both rows then keep them)
        const w = WEATHERS[String(v)] ?? WEATHERS.clear;
        SKY.weather.preset.set(v);
        if (d.rain === w.rain && d.dust === w.dust && d.wind === w.wind && d.lightning === w.lightning) return;
        queueMicrotask(() => {
          const st = useEditor.getState(), me = st.entities.weather, cl = st.entities.clouds, sky = st.entities.sky;
          if (me) st.updateEntity('weather', { data: { ...me.data, preset: String(v), rain: w.rain, dust: w.dust, wind: w.wind, lightning: w.lightning } });
          // (the sky's look and its cover: High and Ultra's volumetric sky)
          // (a project's are kept on every preset: the game made of it is played on others than it was made on)
          if (host().lighting?.vsky || !game().city) {
            if (sky) st.updateEntity('sky', { data: { ...sky.data, look: w.look } });
            if (cl) st.updateEntity('clouds', { data: { ...cl.data, coverage: w.cover } });
          }
        });
      },
    },
    weatherField('rain', 'Rain', 0, 1, 0.01),
    weatherField('dust', 'Harmattan dust', 0, 1, 0.01),
    weatherField('wind', 'Wind (m/s)', 0, 25, 0.5),
    weatherField('windFrom', 'Wind from (°)', 0, 360, 1),
    { k: 'lightning', label: 'Lightning (in rain)', type: 'bool', group: 'Weather', ...SKY.weather.lightning },
  ],
  note: () => 'Rain falls round the camera (as many drops as the preset allows) and what it falls on gets wet, drying over minutes when it stops; harmattan dust draws the haze in and colours it; lightning flashes in a storm. The clouds\' cover changes with the weather (High and Ultra).',
});

export const moonRow = (): SettingsSpec => ({
  id: 'moon', kind: 'sky', name: 'Moon', title: 'Moon', parentId: 'sky', icon: 'moon',
  fields: [
    nightField('phase', 'Phase', 0, 1, 0.01, 'Moon'),
    nightField('moon', 'Moonlight', 0, 4, 0.05, 'Moon'),
  ],
  note: () => (host().lighting?.vsky ? 'The night look\'s moon: it rises opposite the sun.' : 'The moon is the volumetric sky\'s (High and Ultra).'),
});

export const starsRow = (): SettingsSpec => ({
  id: 'stars', kind: 'sky', name: 'Stars', title: 'Stars', parentId: 'sky', icon: 'stars',
  fields: [nightField('stars', 'Star brightness', 0, 4, 0.05, 'Stars')],
  note: () => (host().lighting?.vsky ? 'The night look\'s stars.' : 'The stars are the volumetric sky\'s (High and Ultra).'),
});
