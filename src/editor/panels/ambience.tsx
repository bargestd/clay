// The Sound row (a settings row: src/editor/modules/settings.tsx): the game's sound as a whole (src/sound/ambience.ts).
import { host } from '../host';
import type { SettingsSpec } from '../modules/settings';

// ------------------------------------------------------------------ sound
/** the game's sound as a whole (src/sound/ambience.ts): on or off (the eye too), its level, the city's own */
export const ambienceRow = (): SettingsSpec => ({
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
