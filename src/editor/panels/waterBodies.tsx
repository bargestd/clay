// The Water bodies group's row (a settings row: src/editor/modules/settings.tsx): all the inland water's eye, look and
// reflections, and the numbers of each of its three looks (gpuocean's).
import { useEditor } from '@sculptor/state/store';
import { host } from '../host';
import type { SettingsSpec } from '../modules/settings';
import { WATER_GROUP, waterView } from '../modules/water';
import { SPEC as OCEAN_SPEC } from '../../render/gpuocean/vendor/spec';
import { WATER_GROUPS } from './waterLook';
import { oceanFields } from './sea';

type InlandLook = 'lake' | 'river' | 'lagoon';
/** a look's name: one of the three kinds', or a body's own (its row's name) */
const lookName = (look: string) => (['lake', 'river', 'lagoon'].includes(look) ? `the ${look} look` : `${useEditor.getState().entities[look]?.name ?? look}'s own look`);
/** the Water bodies group (src/editor/modules/water.tsx files the bodies in it): its eye shows or hides all the inland
 *  water, and its Properties are gpuocean's inland looks (they were the Inland water row's: taken from there) */
export const inlandRow = (): SettingsSpec => ({
  view: (hidden) => waterView(hidden),
  id: WATER_GROUP, kind: 'water', group: true, name: 'Water bodies', title: 'Water bodies', movedFrom: 'inland', openGroups: ['Look', 'Reflections'],
  // (the bands: all the inland water, then gpuocean's numbers for each of its three looks, each shut)
  bands: [
    { title: 'Water bodies', sections: ['Look', 'Reflections'] },
    ...(['Lagoons', 'Lakes', 'Rivers'] as const).map((L) => ({ title: L, tone: 'plain' as const, open: false,
      sections: OCEAN_SPEC.map((g) => WATER_GROUPS[g.group]).filter((n) => n && n !== 'Debug').map((n) => `${L} · ${n.toLowerCase()}`),
      label: (sec: string) => { const n = sec.slice(L.length + 3); return n[0].toUpperCase() + n.slice(1); } })),
  ],
  fields: [
    {
      k: 'pin', label: 'Look', type: 'choice', group: 'Look',
      options: [{ value: '', label: 'by the water in view' }, { value: 'lake', label: 'lake' }, { value: 'river', label: 'river' }, { value: 'lagoon', label: 'lagoon' }],
      get: () => { const i = host().gpuSea()?.inland; return i ? i.looks.pin ?? '' : undefined; },
      set: (v) => { const i = host().gpuSea()?.inland; if (i) i.looks.pin = (v || null) as InlandLook | null; },
    },
    {
      k: 'reflEnv', label: 'Surroundings (city, land, boats)', type: 'bool', group: 'Reflections',
      get: () => { const g = host().gpuSea(); return g?.inland && g.pass.envSteps > 0 ? g.inland.env : undefined; },
      set: (v) => { const i = host().gpuSea()?.inland; if (i) i.env = v === true; },
      hint: 'In all the inland water; a body with a look of its own may say otherwise.',
    },
    {
      k: 'reflEnvAmt', label: 'Surroundings amount', type: 'number', min: 0, max: 2, step: 0.01, group: 'Reflections',
      get: () => { const g = host().gpuSea(); return g?.inland && g.pass.envSteps > 0 ? g.inland.envAmount : undefined; },
      set: (v) => { const i = host().gpuSea()?.inland; if (i) i.envAmount = Number(v); },
      hint: 'How much of the surroundings the inland water mirrors (1: as its Fresnel has it); a body with a look of its own may say otherwise.',
    },
    // (gpuocean's panel again, for each look: its numbers; the look worn takes them at once)
    ...(['lagoon', 'lake', 'river'] as const).flatMap((look) => oceanFields(
      () => host().gpuSea()?.inland?.looks.table[look] as Record<string, unknown> | undefined,
      (g) => `${look[0].toUpperCase()}${look.slice(1)}s · ${g.toLowerCase()}`, (id) => `${look}.${id}`, (it) => !it.type)),
  ],
  groupNotes: {
    Look: () => (host().gpuSea()?.inland ? `The eye shows or hides all the inland water; each body's eye, its own. The lagoons (Korle, Sakumono, the Densu delta), the Weija reservoir and the rivers: one look each. The water in view wears ${lookName(host().gpuSea()!.inland!.looks.look)} now: its group's numbers change it (the others, when the camera is over theirs, or with Look set to them). A body with a look of its own (its Properties' Look) wears that over its water instead.`
      : "The eye shows or hides all the inland water; each body's eye, its own. On High and Ultra the inland water is drawn with WebGPU; here the terrain paints it, under a flat surface at each body's level."),
  },
});
