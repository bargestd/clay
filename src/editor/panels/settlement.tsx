// A settlement's Properties (its module: src/editor/modules/settlements.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setData, setDataStep } from '../ui/props';
import { button, group, note, row, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { areaOf } from '../draw';
import { STYLES, longestSide } from '../../gen/place/settlement';
import { isSettlement, lastCount, ringOf, useLaidOut } from '../modules/settlements';

/** a settlement's pane: the settlement (its pattern, a fresh layout), its plots, its lanes, its buildings */
function settlementPanel(e: EntityBase): Items {
  useLaidOut();
  const d = e.data, plot = d.plot as [number, number], fl = d.floors as [number, number], c = lastCount.get(e.id);
  const setStyle = (k: string) => {
    const st = STYLES[k], s = useEditor.getState();
    s.pushHistory('Settlement style');
    s.updateEntity(e.id, { data: { ...s.entities[e.id].data, style: k, plot: [...st.plot], lane: st.lane, built: st.built, floors: [...st.floors], walls: st.walls } });
  };
  const angled = d.angle !== null && d.angle !== undefined;
  return [group(e.name, [
    section('Settlement', [
      row('Area', `${(areaOf(ringOf(e)) / 1e4).toFixed(2)} ha${c ? `, ${c.buildings} buildings, ${c.walls} walls` : ''}`),
      select('Pattern', String(d.style), Object.entries(STYLES).map(([k, s]) => ({ value: k, label: s.name })), setStyle),
      button('Lay out again', () => setDataStep(e.id, 'seed', Math.floor(Math.random() * 1e6), 'Lay out again')),
      note("Each plot fronts a lane; plots on water, on the city's buildings or on a road are left empty. The buildings are built like the city's (in the block's mesh: no draw added), the walls on High and Ultra. They are the settlement's: a change lays them out again. Drag a round handle to reshape the outline."),
    ]),
    section('Plots', [
      slider('Plot width (m)', plot[0], [8, 60, 0.5], (v) => setData(e.id, 'plot', [v, plot[1]]), { history: 'Plot size' }),
      slider('Plot depth (m)', plot[1], [8, 60, 0.5], (v) => setData(e.id, 'plot', [plot[0], v]), { history: 'Plot size' }),
      slider('Plots built', Number(d.built), [0.1, 1, 0.01], (v) => setData(e.id, 'built', v), { history: 'Plots built' }),
    ]),
    section('Lanes', [
      slider('Lanes (m)', Number(d.lane), [2, 24, 0.5], (v) => setData(e.id, 'lane', v), { history: 'Lane width' }),
      slider("Lanes' direction (°)", angled ? Math.round((Number(d.angle) * 180) / Math.PI) : Math.round((longestSide(ringOf(e)) * 180) / Math.PI), [-180, 180, 1],
        (v) => setData(e.id, 'angle', (v * Math.PI) / 180), { history: 'Lane direction' }),
      angled && button('Lanes along its longest side', () => setDataStep(e.id, 'angle', null, 'Lane direction')),
    ]),
    section('Buildings', [
      slider('Floors, fewest', fl[0], [1, 12, 1], (v) => setData(e.id, 'floors', [v, Math.max(v, fl[1])]), { history: 'Floors' }),
      slider('Floors, most', fl[1], [1, 12, 1], (v) => setData(e.id, 'floors', [Math.min(v, fl[0]), v]), { history: 'Floors' }),
      toggle('Compound walls (High, Ultra)', !!d.walls, (v) => setDataStep(e.id, 'walls', v, 'Settlement walls')),
    ]),
  ], { tone: 'selection', key: 'settlement' })];
}

/** a settlement's pane (none for the settlements' group) */
export function settlementsPanel(e: EntityBase): Items {
  return isSettlement(e) ? settlementPanel(e) : [];
}
