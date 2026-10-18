// The Ground's row (a settings row: src/editor/modules/settings.tsx): the terrain's uniforms.
import * as THREE from 'three';
import { host } from '../host';
import type { Field, SettingsSpec } from '../modules/settings';

const hex = (c: THREE.Color) => '#' + c.getHexString();

// ------------------------------------------------------------------ ground
function terrainU<K extends 'uRelief' | 'uMacSat' | 'uMacBG' | 'uCarpetH' | 'uSplatFar' | 'uSplatNear'>(k: K, label: string, min: number, max: number, step: number, group = 'Ground'): Field {
  return {
    k, label, type: 'number', min, max, step, group,
    get: () => host().terrainR()?.u[k].value, set: (v) => { const t = host().terrainR(); if (t) t.u[k].value = Number(v); },
  };
}

export const groundRow = (): SettingsSpec => ({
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
