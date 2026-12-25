// A fishing beach's Properties (its module: src/editor/modules/aquatic.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { setData, setDataStep } from '../ui/props';
import { button, group, note, row, section, select, slider, type Items } from '../ui/panel/items';
import { areaOf } from '../draw';
import { counts, isZone, ringOf, useCounts } from '../modules/aquatic';

/** a beach's pane: the beach (what is on it now, a fresh layout), its canoes, what stands on the sand */
function zonePanel(e: EntityBase): Items {
  useCounts();
  const d = e.data;
  return [group(e.name, [
    section('Fishing beach', [
      row('Area', `${(areaOf(ringOf(e)) / 1e4).toFixed(2)} ha`),
      counts.get(e.id) && row('Now', counts.get(e.id)),
      button('Lay out again', () => setDataStep(e.id, 'seed', Math.floor(Math.random() * 1e6), 'Lay out again')),
      note("Draw it over the beach and the water: canoes are drawn up on the sand with their bows to the sea, others ride the swell off it, the smokers stand back from the water. They are the beach's: a change lays them out again. Drag a round handle to reshape it."),
    ]),
    section('Canoes and boats', [
      select('Which canoes', String(d.fleet ?? 'mixed'), [{ value: 'mixed', label: 'Every size' }, { value: 'big', label: 'Mostly big ones, as at James Town' }, { value: 'small', label: 'Mostly small ones, as at La' }],
        (v) => setDataStep(e.id, 'fleet', v, 'Which canoes'), { hint: 'From a paddler\'s dugout of 6 m to the purse-seine canoes of 21 m' }),
      slider('Canoes drawn up', Number(d.beached), [0, 60, 1], (v) => setData(e.id, 'beached', v), { history: 'Canoes' }),
      slider('Canoes afloat', Number(d.afloat), [0, 40, 1], (v) => setData(e.id, 'afloat', v), { history: 'Canoes' }),
      slider('Fishing boats at anchor', Number(d.boats ?? 0), [0, 8, 1], (v) => setData(e.id, 'boats', v), { history: 'Fishing boats' }),
    ]),
    section('On the sand', [
      slider('Fish smokers', Number(d.smokers), [0, 30, 1], (v) => setData(e.id, 'smokers', v), { history: 'Smokers' }),
      slider('Umbrellas', Number(d.umbrellas), [0, 30, 1], (v) => setData(e.id, 'umbrellas', v), { history: 'Umbrellas' }),
    ]),
  ], { tone: 'selection', key: 'zone' })];
}

/** a fishing beach's pane (none for the beaches' group) */
export function aquaticPanel(e: EntityBase): Items {
  return isZone(e) ? zonePanel(e) : [];
}
