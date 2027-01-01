// The Properties of a project's cars and of the roads they drive (src/editor/modules/ownCars.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { CARS, carKind } from '../../data/cars';
import { armedCar, armCar, isCar, isRoad, LANE, roadOf, roadPath } from '../modules/ownCars';
import { host } from '../host';
import { ownRoadTabs, type Seen } from './ownRoad';
import { armTool } from '../toolAvailability';
import { setData, setDataStep } from '../ui/props';
import { button, buttons, color, group, note, row, select, slider, toggle, type Items } from '../ui/panel/items';

const all = (is: (e: EntityBase) => boolean): number => Object.values(useEditor.getState().entities).filter(is).length;
const kinds = CARS.map((c) => ({ value: c.id, label: c.name }));

export function carPanel(e: EntityBase): Items {
  if (!isCar(e)) return [group('Cars', [
    select('The Car tool places', CARS[armedCar()].id, kinds, (v) => { armCar(CARS.findIndex((c) => c.id === v)); armTool('place.car', 'Car'); }),
    row('Placed', String(all(isCar))),
    note('A car stands where it is put. Traffic goes round it, or waits behind it where there is no room.'),
  ], { tone: 'selection', key: 'cars' })];
  const k = carKind(String(e.data.car));
  return [group(e.name, [
    select('Kind', k.id, kinds, (v) => { const s = useEditor.getState(); s.pushHistory('Kind of car'); s.updateEntity(e.id, { ...(e.name === k.name && { name: carKind(v).name }), data: { ...e.data, car: v } }); }),
    color('Paint', String(e.data.colour), (v) => setData(e.id, 'colour', v)),
    toggle('Lamps lit', !!e.data.lamps, (v) => setDataStep(e.id, 'lamps', v, 'Car lamps')),
    row('Size', `${k.size[0].toFixed(1)} by ${k.size[1].toFixed(1)} m, ${k.size[2].toFixed(1)} m high`),
    buttons(button('Duplicate', () => useEditor.getState().duplicateEntities([e.id])), button('Delete', () => useEditor.getState().removeEntities([e.id]))),
  ], { tone: 'selection', key: 'car' })];
}

const SPEEDS = [{ value: '12', label: 'Slow: 18 km/h' }, { value: '10', label: 'A street: 29 km/h' }, { value: '4', label: 'A main road: 40 km/h' }, { value: '2', label: 'A fast road: 50 km/h' }, { value: '1', label: 'A motorway: 70 km/h' }];
export function carRoadPanel(e: EntityBase): Items {
  if (!isRoad(e)) return [group('Roads for cars', [
    button('Draw a road', () => armTool('carroad.draw', 'Road for cars')),
    row('Drawn', String(all(isRoad))),
    note('Traffic drives them as soon as they are drawn. An end put on another road joins it, and two that cross make a junction. Pick one to set its lanes, what it is made of, its lines, its kerbs and its footways.'),
  ], { tone: 'selection', key: 'roads' })];
  const lf = Number(e.data.lf), lb = Number(e.data.lb);
  // (as wide as its lanes, whatever it was)
  const lanes = (f: number, b: number, step: string): void => { const s = useEditor.getState(); s.pushHistory(step); s.updateEntity(e.id, { data: { ...e.data, lf: f, lb: b, hw: ((f + b) * LANE) / 2 } }); };
  const now = (): EntityBase => useEditor.getState().entities[e.id] ?? e;
  const set = (p: Partial<Seen>, step: string | null): void => { const s = useEditor.getState(); if (step) s.pushHistory(step); s.updateEntity(e.id, { data: { ...now().data, ...p } }); };
  return ownRoadTabs({ name: e.name, road: () => roadOf(now()), set, worn: host().q.roadWear > 0, first: [
    select('Traffic', lb ? 'both' : 'one', [{ value: 'both', label: 'Both ways' }, { value: 'one', label: 'One way' }], (v) => lanes(lf, v === 'one' ? 0 : lf, 'Road: ways')),
    select(lb ? 'Lanes each way' : 'Lanes', String(lf), ['1', '2', '3'].map((v) => ({ value: v, label: v })), (v) => lanes(Number(v), lb ? Number(v) : 0, 'Road: lanes')),
    slider('Width', Number(e.data.hw) * 2, [(lf + lb) * 2.6, (lf + lb) * 5, 0.1], (v) => setData(e.id, 'hw', +(v / 2).toFixed(2)), { history: 'Road: width', suffix: ' m' }),
    select('Speed', String(e.data.cls), SPEEDS, (v) => setDataStep(e.id, 'cls', Number(v), 'Road: speed')),
    ...roadPath.panel(e),
  ] });
}
