// The Sea's row in a project of one's own (the Water pack): the sea round its floor, src/render/water/openSea.ts.
import { openSeaNow, SEA, type SeaLook } from '../../render/water/openSea';
import type { Field, SettingsSpec } from '../modules/settings';

export const openSeaRow = (): SettingsSpec => {
  const field = <K extends keyof SeaLook>(k: K, f: Omit<Field, 'k' | 'group' | 'get' | 'set'>): Field => ({ ...f, k, group: 'Sea', get: () => (openSeaNow()?.look ?? SEA)[k], set: (v) => { const s = openSeaNow(); if (s) s.set({ ...s.look, [k]: v }); } });
  return {
    id: 'openSea', kind: 'water', name: 'Sea', title: 'Sea',
    fields: [
      field('on', { label: 'Sea round the floor', type: 'bool' }),
      field('level', { label: 'Level (m from the floor)', type: 'number', min: -8, max: -0.3, step: 0.05 }),
      field('waves', { label: 'Waves', type: 'number', min: 0, max: 1, step: 0.01 }),
      field('colour', { label: 'Colour', type: 'color', hint: 'of the still sea: Low and Medium, and browsers without WebGPU' }),
    ],
    note: () => 'The floor stands in it like a quay, with deep water beside it: there is no beach.',
  };
};
