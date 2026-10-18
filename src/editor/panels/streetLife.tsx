// Street life's row (a settings row: src/editor/modules/settings.tsx): what is shown, and how many (on reload).
import { Btn } from '@sculptor/ui/controls';
import { host } from '../host';
import type { Field, SettingsSpec } from '../modules/settings';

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

export const lifeRow = (): SettingsSpec => ({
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
