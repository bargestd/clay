// A planted area's Properties (its module: src/editor/modules/vegAreas.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setData, setDataStep } from '../ui/props';
import { button, buttons, group, note, row, section, slider, toggle, type Items } from '../ui/panel/items';
import { areaOf } from '../draw';
import { leavesSection } from './fallenLeaves';
import { SPECIES_NAMES } from '../ext/plants/module';
import { PRESETS, isArea, ringOf } from '../modules/vegAreas';

/** an area's pane: the area (clearing it first, a fresh scatter), its planting (a preset, the density, the sizes), its
 *  mix of species */
function areaPanel(e: EntityBase): Items {
  const d = e.data, mix = d.mix as number[], k = d.k as [number, number], ring = ringOf(e), ha = areaOf(ring) / 1e4;
  return [group(e.name, [
    section('Planted area', [
      row('Area', `${ha.toFixed(2)} ha, about ${Math.round(ha * Number(d.density) * 0.8)} plants`),
      toggle('Take out what grows there first', !!d.clear, (v) => setDataStep(e.id, 'clear', v, 'Planting')),
      button('Scatter again', () => setDataStep(e.id, 'seed', Math.floor(Math.random() * 1e6), 'Planting')),
      note("Scattered by the vegetation as the city's own plants are, kept off water, buildings and roads; on lighter presets thinned as theirs are. Drag a round handle to reshape the outline; a double-click on it adds one, on a handle removes it."),
    ]),
    section('Planting', [
      buttons(...PRESETS.map((p) => button(p.name, () => { const st = useEditor.getState(); st.pushHistory('Planting'); st.updateEntity(e.id, { data: { ...st.entities[e.id].data, mix: [...p.mix], density: p.density, k: [...p.k] } }); }, { key: p.name }))),
      slider('Plants a hectare', Number(d.density), [10, 1200, 10], (v) => setData(e.id, 'density', v), { history: 'Planting density' }),
      slider('Smallest (size class)', k[0], [8, 31, 1], (v) => setData(e.id, 'k', [Math.min(v, k[1]), k[1]]), { history: 'Planting size' }),
      slider('Largest (size class)', k[1], [8, 31, 1], (v) => setData(e.id, 'k', [k[0], Math.max(v, k[0])]), { history: 'Planting size' }),
    ]),
    section('Species', SPECIES_NAMES.map((n, i) => slider(n, mix[i] ?? 0, [0, 1, 0.05], (v) => { const m = [...mix]; m[i] = v; setData(e.id, 'mix', m); }, { history: 'Planting mix' }))),
    leavesSection(e),
  ], { tone: 'selection', key: 'area' })];
}

/** a planted area's pane (none for the planted areas' group) */
export function vegAreasPanel(e: EntityBase): Items {
  return isArea(e) ? areaPanel(e) : [];
}
