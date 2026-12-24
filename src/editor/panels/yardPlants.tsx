// A building's yard plants in its Properties (Quality.yardPlants; src/gen/yardPlants.ts, wasm/accra-gen yardplants.rs):
// whether its compound is planted, how thickly, which kinds, and whether it keeps a garden. Unset is the generator's
// (by the house's hash and how leafy its district is). The entity's data is written to world.json as
// BuildingEdit.yardPlants / yardDensity / yardKinds / yardGarden (src/editor/modules/buildings.tsx). A single plant of
// the yard is picked, moved, changed and taken out as any plant is (the yards' plants are in the chunks' own records
// before the editor's plant edits are applied: src/workers/gen.worker.ts).
import type { EntityBase } from '@sculptor/core/types';
import type { BuildingEdit } from '../../data/worldEdits';
import type { LayerKind } from '../../workers/protocol';
import { YARD_ALL, YARD_KINDS } from '../../gen/yardPlants';
import { host } from '../host';
import { regenBlock } from '../regen';
import { setData, setDataStep } from '../ui/props';
import { button, check, note, section, select, slider, sub, type Items } from '../ui/panel/items';

const ON_OFF = [{ value: '', label: 'as generated' }, { value: 'on', label: 'Yes' }, { value: 'off', label: 'No' }];

export function yardPlantsSection(e: EntityBase): Items[number] {
  if (!(host().q.yardPlants > 0)) return false;
  const d = e.data;
  const dens = Number(d.yardDensity ?? -1), kinds = Number(d.yardKinds ?? -1), k = kinds >= 0 ? kinds : YARD_ALL;
  const flip = (bit: number, on: boolean) => setDataStep(e.id, 'yardKinds', on ? k | (1 << bit) : k & ~(1 << bit), 'Yard plant kinds');
  return section('Yard plants', [
    select(`Planted${d.yardPlants ? ' •' : ''}`, String(d.yardPlants ?? ''), ON_OFF, (v) => setDataStep(e.id, 'yardPlants', v, 'Yard planted')),
    slider(`How thick${dens >= 0 ? ' •' : ''}`, dens >= 0 ? dens : 1, [0, 2, 0.05], (v) => setData(e.id, 'yardDensity', v), { history: 'Yard plants, how thick', key: 'yardDensity' }),
    dens >= 0 && button('Thickness as generated', () => setDataStep(e.id, 'yardDensity', -1, 'Yard plants, how thick')),
    select(`Garden${d.yardGarden ? ' •' : ''}`, String(d.yardGarden ?? ''), ON_OFF, (v) => setDataStep(e.id, 'yardGarden', v, 'Yard garden')),
    sub(`Kinds${kinds >= 0 ? ' •' : ''}`, [
      ...YARD_KINDS.map((y) => check(y.label, ((k >> y.bit) & 1) === 1, (on) => flip(y.bit, on))),
      kinds >= 0 && button('Kinds as generated', () => setDataStep(e.id, 'yardKinds', -1, 'Yard plant kinds')),
    ].filter(Boolean) as Items),
    note('Fruit trees where the yard has room for their crowns, beds along the walls, a climber at the gate, pots by the house and the gate, a garden of ridges behind the house. Pick a single plant to move, change or take it out.', { tone: 'tip' }),
    !(host().q.yardShrubs) && note('This quality draws the yards\' trees only; the shrubs, crops and pots are on Medium and up.'),
    !(host().q.yardPots > 0) && host().q.yardShrubs && note('This quality draws no pots or ridges (High and Ultra) and none of the plants in them.'),
  ].filter(Boolean) as Items);
}

/** the entity's data from the building's edit */
export function yardPlantsData(ed: BuildingEdit): { yardPlants: string; yardDensity: number; yardKinds: number; yardGarden: string } {
  return {
    yardPlants: ed.yardPlants === undefined ? '' : ed.yardPlants ? 'on' : 'off', yardDensity: ed.yardDensity ?? -1,
    yardKinds: ed.yardKinds ?? -1, yardGarden: ed.yardGarden === undefined ? '' : ed.yardGarden ? 'on' : 'off',
  };
}

/** the edit from the entity's data (only what is set) */
export function yardPlantsEdit(x: Record<string, unknown>, out: BuildingEdit): void {
  if (x.yardPlants === 'on' || x.yardPlants === 'off') out.yardPlants = x.yardPlants === 'on';
  if (Number(x.yardDensity) >= 0) out.yardDensity = +Number(x.yardDensity).toFixed(2);
  if (Number(x.yardKinds) >= 0) out.yardKinds = Number(x.yardKinds) & YARD_ALL;
  if (x.yardGarden === 'on' || x.yardGarden === 'off') out.yardGarden = x.yardGarden === 'on';
}

/** the reset's values (src/editor/panels/building.tsx) */
export const YARD_RESET = { yardPlants: '', yardDensity: -1, yardKinds: -1, yardGarden: '' };

/** a building's edit changed: its block's plants dealt again (its yard's, and the neighbours' where it moved or went) */
export function yardRegen(key: string): void {
  if (host().q.yardPlants > 0) regenBlock(key, ['veg' as string as LayerKind]);
}
