// The Sea's row (a settings row: src/editor/modules/settings.tsx): its bands as a water body's (Features, Sea bed, Water
// settings, then Plain sea and Outline; Kobina, 18 Oct 2026), and the fields of gpuocean's own panel that the Water
// bodies group's row has too (oceanFields). What a control does is its label's tooltip.
import * as THREE from 'three';
import { useEditor } from '@sculptor/state/store';
import type { EntityBase } from '@sculptor/core/types';
import { host } from '../host';
import { coalesce, type Field, type SettingsSpec } from '../modules/settings';
import type { SettingValue } from '../../data/worldEdits';
import { BED_START, seaBedNow, type BedShape } from '../../render/water/seaBed';
import { SPEC as OCEAN_SPEC, type SpecItem } from '../../render/gpuocean/vendor/spec';
import { presetParams } from '../../render/gpuocean/inland';
import { OCEAN_LOOKS, WATER_GROUPS, specLabel } from './waterLook';
import { button, group, row, section } from '../ui/panel/items';

const hex = (c: THREE.Color) => '#' + c.getHexString();

// ------------------------------------------------------------------ water
// gpuocean's own panel (its src/ui.js SPEC, cut out as it is: render/gpuocean/vendor/spec.js), group by group, for the
// water: its waves, ripples, the surface seen from above (s), the water seen from under it (uw), both, its foam and its
// debug switches. Not its scene, sky and clouds groups: the sky is the game's.
/** fields over a params object for gpuocean's water groups; `key` names the setting, `filter` drops items */
export function oceanFields(params: () => Record<string, unknown> | undefined, group: (g: string) => string, key: (id: string) => string,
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
        out.push({ k, label: specLabel(it), type: 'number', min: it.min, max: it.max, step: it.step, group: grp, hint: it.hint,
          get: () => params()?.[id] as number | undefined, set: (v) => { const p = params(); if (p) p[id] = Number(v); } });
      }
    }
  }
  return out;
}

// ---- gpuocean's looks (its presets: src/ui.js PRESETS, vendor/presets.js), as its panel applies one (inland.ts
// presetParams: not its sky and clouds, which are the game's, nor the swell's heading, which is Accra's geography)
/** the sea's look: the preset's numbers in its record (each a change, as if moved by hand), one step */
function pickSeaLook(v: SettingValue, e: EntityBase): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  const params = new Set(OCEAN_SPEC.flatMap((g) => g.items.map((it) => it.id)));
  // (the game's own: every number of the look taken off, so the sea's own come back)
  const data: Record<string, unknown> = Object.fromEntries(Object.entries(cur.data).filter(([k]) => !params.has(k) && k !== 'preset'));
  if (v) {
    const p = presetParams(String(v)) as unknown as Record<string, unknown>;
    for (const g of OCEAN_SPEC) if (WATER_GROUPS[g.group]) for (const it of g.items) if (!it.type && !it.skipParam && !it.inland && it.id !== 'waveDir') data[it.id] = p[it.id];
    data.preset = String(v);
  }
  s.pushHistory(`Sea look: ${OCEAN_LOOKS.find((l) => l.value === v)?.label ?? "Accra's sea"}`);
  s.updateEntity(e.id, { data });
}

// ---- the sea bed (src/render/water/seaBed.ts): its four numbers, made into the bed a moment after the last change;
// with none of them changed, the pipeline's bed
const BED_KEYS = { bedDepth: 'depth', bedEdge: 'edge', bedFalloff: 'falloff', bedTaper: 'taper' } as const;
type BedKey = keyof typeof BED_KEYS;
let bedWant: BedShape | null = null;
const reshapeBed = coalesce(() => { void host().shapeSeaBed(bedWant).catch((err: unknown) => console.warn('sea bed', err)); }, 450);
function bedField(k: BedKey, label: string, min: number, max: number, step: number, hint?: string): Field {
  return {
    k, label, type: 'number', min, max, step, group: 'Shape', hint,
    get: () => (seaBedNow() ?? BED_START)[BED_KEYS[k]],
    set: (_v, d) => {
      // (the record's bed numbers, the rest as they start; none in it: the pipeline's bed)
      const has = (Object.keys(BED_KEYS) as BedKey[]).some((q) => q in d);
      bedWant = has ? { depth: Number(d.bedDepth ?? BED_START.depth), edge: Number(d.bedEdge ?? BED_START.edge), falloff: Number(d.bedFalloff ?? BED_START.falloff),
        taper: Number(d.bedTaper ?? BED_START.taper) } : null;
      reshapeBed();
    },
  };
}

const gpu = () => host().gpuSea();
export const seaRow = (): SettingsSpec => ({
  view: (hidden) => host().setTerrain({ seaVisible: !hidden }),
  id: 'sea', kind: 'water', name: 'Sea', title: 'Sea', openGroups: ['Drawing', 'Look', 'Reflections', 'Shape', 'Under the water'],
  // (the bands: the sea itself (its look, its reflections, the view under it), its bed, the look's numbers, the plain sea's)
  bands: [
    { title: 'Features', sections: ['Drawing', 'Look', 'Reflections', 'Under the water'] },
    { title: 'Sea bed', sections: ['Shape'] },
    { title: 'Water settings', tone: 'plain', open: false, sections: ['Waves', 'Ripples', 'Seen from above', 'Seen from under', 'Above and under', 'Foam', 'Debug'] },
    { title: 'Plain sea', sections: ['Plain sea'] },
  ],
  fields: [
    { k: 'on', label: 'Drawn', type: 'bool', group: 'Drawing', get: () => gpu()?.on, set: (v) => { const g = gpu(); if (g) g.on = v === true; } },
    { k: 'gain', label: 'Brightness by day', type: 'number', min: 0.2, max: 4, step: 0.02, group: 'Drawing', get: () => gpu()?.gain, set: (v) => { const g = gpu(); if (g) g.gain = Number(v); } },
    { k: 'nightGain', label: 'Brightness at night (share)', type: 'number', min: 0, max: 1.5, step: 0.01, group: 'Drawing', get: () => gpu()?.nightGain, set: (v) => { const g = gpu(); if (g) g.nightGain = Number(v); } },
    // (gpuocean's looks: a preset writes its numbers into the groups below, which stay free to move)
    {
      k: 'preset', label: 'Preset', type: 'choice', group: 'Look', options: [{ value: '', label: "Accra's sea (the game's own)" }, ...OCEAN_LOOKS],
      get: () => (gpu() ? '' : undefined), set: () => { /* its numbers are the fields' */ }, pick: pickSeaLook,
      hint: 'A preset sets every number under Water settings; each stays free to move after.',
    },
    // (each reflection a switch and an amount: 1 is gpuocean's own, the switch off is 0)
    {
      k: 'reflSky', label: 'Sky', type: 'bool', group: 'Reflections', get: () => { const g = gpu(); return g ? g.ocean.refl.sky > 0 : undefined; },
      set: (v, d) => { const g = gpu(); if (g) g.ocean.refl.sky = v === true ? Number(d.reflSkyAmt ?? 1) : 0; },
    },
    {
      k: 'reflSkyAmt', label: 'Sky amount', type: 'number', min: 0, max: 2, step: 0.01, group: 'Reflections',
      get: () => { const g = gpu(); return g ? g.ocean.refl.sky || 1 : undefined; },
      set: (v, d) => { const g = gpu(); if (g && d.reflSky !== false) g.ocean.refl.sky = Number(v); },
      hint: 'How much of the sky the sea mirrors (1: as the water has it).',
    },
    {
      k: 'reflSun', label: 'Sun glitter', type: 'bool', group: 'Reflections', get: () => { const g = gpu(); return g ? g.ocean.refl.sun > 0 : undefined; },
      set: (v, d) => { const g = gpu(); if (g) g.ocean.refl.sun = v === true ? Number(d.reflSunAmt ?? 1) : 0; },
    },
    {
      k: 'reflSunAmt', label: 'Sun glitter amount', type: 'number', min: 0, max: 2, step: 0.01, group: 'Reflections',
      get: () => { const g = gpu(); return g ? g.ocean.refl.sun || 1 : undefined; },
      set: (v, d) => { const g = gpu(); if (g && d.reflSun !== false) g.ocean.refl.sun = Number(v); },
      hint: 'How bright the sun’s glitter on the waves is (1: as the water has it).',
    },
    {
      k: 'reflEnv', label: 'Surroundings (city, land, boats)', type: 'bool', group: 'Reflections', get: () => { const g = gpu(); return g && g.pass.envSteps > 0 ? g.env : undefined; },
      set: (v) => { const g = gpu(); if (g) g.env = v === true; },
    },
    {
      k: 'reflEnvAmt', label: 'Surroundings amount', type: 'number', min: 0, max: 2, step: 0.01, group: 'Reflections',
      get: () => { const g = gpu(); return g && g.pass.envSteps > 0 ? g.envAmount : undefined; },
      set: (v) => { const g = gpu(); if (g) g.envAmount = Number(v); },
      hint: 'How much of the city, the land and the boats the sea mirrors (1: as its Fresnel has it).',
    },
    bedField('bedDepth', 'Depth (m)', 2, 150, 0.5, 'How deep the sea gets, away from every shore.'),
    bedField('bedEdge', 'Edge (m)', 0, 1500, 5, 'How far out from a shore the ground stays as it is (the beach, the shallows, the surf).'),
    bedField('bedFalloff', 'Falloff (m)', 10, 6000, 10, 'Over how far past the edge the bed falls to its depth.'),
    bedField('bedTaper', 'Taper', 0, 1, 0.01, 'The fall’s shape: 0 drops at the edge and levels out, 0.5 an even slope, 1 slopes gently and then drops.'),
    {
      k: 'underwater', label: 'Underwater view', type: 'bool', group: 'Under the water', get: () => gpu()?.dive,
      set: (v) => { const g = gpu(); if (g) g.dive = v === true; },
      hint: 'On: the camera may go below the surface, down to the bed (never into the ground), and sees the water from inside. Off: the surface is its floor.',
    },
    // (gpuocean's panel, as it is: its waves, ripples, above and under the water, foam, debug; not the inland water's edge)
    ...oceanFields(() => gpu()?.ocean.params as Record<string, unknown> | undefined, (g) => g, (id) => id, (it) => !it.inland),
    {
      k: 'plane', label: 'Colour (plain sea)', type: 'color', group: 'Plain sea',
      get: () => (gpu() ? undefined : hex((host().seaPlane().material as THREE.MeshStandardMaterial).color)),
      set: (v) => { (host().seaPlane().material as THREE.MeshStandardMaterial).color.set(String(v)); },
    },
  ],
  groupNotes: {
    Reflections: () => (gpu()?.pass.envSteps ? 'Each a switch and an amount (1: as the water has it). Surroundings: what is on screen of the city, the land and the boats, traced across the picture and taken in by Fresnel (most at a slant, least looking straight down).'
      : 'Each a switch and an amount (1: as the water has it). This preset does not reflect the surroundings (Quality.waterEnv).'),
    Shape: () => 'Only where the sea is: inside its outline and below sea level. Ground above sea level inside the outline is an island: it stays as it is, and its shore counts as a shore. Reset puts back the bed as it was made.',
  },
  note: () => (gpu() ? '' : 'This browser or preset draws the plain sea: the sea of High and Ultra needs WebGPU and the lighting chain.'),
  items: () => {
    const sea = useEditor.getState().entities['water:sea'], q = (sea?.data.pts as unknown[] | undefined) ?? [];
    return [group('Outline', [section('Outline', [
      row('Points', q.length ? `${q.length}, ${sea?.data.edited ? 'reshaped' : 'traced from the data'}` : '…'),
      button('Reshape the outline', () => useEditor.getState().select(['water:sea'])),
    ], { hint: "Where there may be sea. Its edge is the ground's; ground lowered below sea level outside it stays dry ground." })], { tone: 'plain', open: false, key: 'band:outline' })];
  },
});
