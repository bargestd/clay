// A hedge's Properties (its module: src/editor/modules/hedges.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { setData, setDataStep } from '../ui/props';
import { group, section, select, slider, type Items } from '../ui/panel/items';
import { HEDGE_PLANTS, HEDGE_SHAPES } from '../../data/worldEdits';
import { hedgePath, hedgeRec, isHedge } from '../modules/hedges';

const PLANT_OPTIONS = HEDGE_PLANTS.map((p, i) => ({ value: String(i), label: p.label }));
const SHAPE_OPTIONS = HEDGE_SHAPES.map((s, i) => ({ value: String(i), label: s }));

/** a hedge's pane: its plant, its shape, its path */
function hedgePanel(e: EntityBase): Items {
  const r = hedgeRec(e), flowers = HEDGE_PLANTS[r.plant]?.flower != null;
  return [group(e.name, [
    section('Plant', [
      select('Plant', String(r.plant), PLANT_OPTIONS, (v) => setDataStep(e.id, 'plant', Number(v), 'Hedge plant')),
      flowers && slider('In flower', r.flowers, [0, 1, 0.05], (v) => setData(e.id, 'flowers', v), { history: 'Hedge flowers' }),
    ]),
    section('Shape', [
      select('Shape', String(r.shape), SHAPE_OPTIONS, (v) => setDataStep(e.id, 'shape', Number(v), 'Hedge shape')),
      slider('Height (m)', r.h, [0.3, 4, 0.05], (v) => setData(e.id, 'h', v), { history: 'Hedge height' }),
      slider('Width (m)', r.w, [0.3, 3, 0.05], (v) => setData(e.id, 'w', v), { history: 'Hedge width' }),
      slider('Clipped (loose .. neat)', r.trim, [0, 1, 0.05], (v) => setData(e.id, 'trim', v), { history: 'Hedge clipping' }),
    ]),
    ...hedgePath.panel(e),
  ], { tone: 'selection', key: 'hedge' })];
}

/** a hedge's pane (none for the hedges' group) */
export function hedgesPanel(e: EntityBase): Items {
  return isHedge(e) ? hedgePanel(e) : [];
}
