// One of the city's own selling points (its module: src/editor/modules/cityStands.tsx): what it sells, what a placed one
// has, and back as the city has it.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setData } from '../ui/props';
import { button, group, note, section, select, slider, type Items } from '../ui/panel/items';
import { recipeOf, standBack, standEdited } from '../modules/cityStands';
import { tradeColour, TRADE_KINDS } from '../../render/gameProps';
import type { TradeSet } from '../../data/worldEdits';
import { standItems } from './trade';

export function cityStandPanel(e: EntityBase): Items {
  const d = e.data, id = recipeOf(e), k = TRADE_KINDS.findIndex((q) => q.id === id), kind = TRADE_KINDS[k], hd = ((((-e.rotation[1] * 180) / Math.PI) % 360) + 360) % 360;
  const set = (p: Partial<EntityBase>) => useEditor.getState().updateEntity(e.id, p);
  // (the colour the city's file gave it, before the one its seed picks: a beach's blocks; another kind has its own)
  const own = (slot: number) => { const c = id === d.was ? (d.look as number[] | undefined)?.[slot] : 0; return c ? `#${(c - 1).toString(16).padStart(6, '0')}` : null; };
  const change = (to: string) => {
    const st = useEditor.getState();
    st.pushHistory('What it sells');
    // (the colours picked were the other's)
    st.updateEntity(e.id, { name: TRADE_KINDS.find((q) => q.id === to)?.name ?? e.name, data: { ...e.data, recipe: to === d.was ? '' : to, colour: '', trade: { ...(d.trade as TradeSet | undefined), b: undefined, c: undefined } } });
  };
  return [group(e.name, [
    section('What it sells', [
      select('Stand', id, TRADE_KINDS.filter((q) => !q.hidden).map((q) => ({ value: q.id, label: q.name })), change),
    ]),
    ...(kind ? [standItems(e, kind, { colour: String(d.colour ?? ''), trade: (d.trade as TradeSet | undefined) ?? {}, stock: Number(d.baseStock), age: Number(d.baseAge) }, (slot) => own(slot) ?? tradeColour(k, Number(d.seed), slot))] : []),
    section('Place and size', [
      slider('Facing (° from north)', +hd.toFixed(0), [0, 359, 1], (v) => set({ rotation: [0, (-v * Math.PI) / 180, 0] }), { history: 'Turn' }),
      slider('Scale', e.scale[0], [0.2, 5, 0.05], (v) => set({ scale: [v, v, v] }), { history: 'Scale' }),
      slider('Lift (m)', Number(d.lift ?? 0), [-3, 30, 0.05], (v) => setData(e.id, 'lift', v), { history: 'Lift' }),
      note('Move (M) moves it on the ground, the ring turns it.', { tone: 'tip' }),
      note("The city's own, stood by its rules. Delete or the eye takes it out (undo, or the eye on its row under the block's Selling points, brings it back)."),
      standEdited(e) && button('Back as the city has it', () => standBack(e)),
    ]),
  ], { tone: 'selection', key: 'citystand' })];
}
