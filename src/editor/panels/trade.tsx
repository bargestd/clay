// A market stand's section of its Properties (a placed asset's pane: src/editor/panels/asset.tsx; the stands: src/render/
// trade.ts, wasm/accra-trade, tools/trade): its colours, how much is left on it, how cold its drinks are, how worn it is,
// and whether it shuts at night. What is not set is the recipe's own, picked by the stand's seed.
import type { EntityBase } from '@sculptor/core/types';
import { useEditor } from '@sculptor/state/store';
import { setData, setDataStep } from '../ui/props';
import { button, color, note, section, select, slider, toggle, type Items } from '../ui/panel/items';
import { recOf } from '../modules/placedAssets';
import { tradeOf, tradeOwnColour, TRADE_AGE, type TradeKind } from '../../render/gameProps';
import type { TradeSet } from '../../data/worldEdits';

/** the stand's section, or null when it is not one */
export function tradeItems(e: EntityBase): Items | null {
  const r = recOf(e), k = tradeOf(r.asset);
  return k && [standItems(e, k, { colour: r.colour ?? '', trade: r.trade ?? {}, stock: 1, age: TRADE_AGE }, (slot) => tradeOwnColour(r, slot))];
}

/** a stand's colours, goods, age and hours (`stock`, `age`: what it has with none set; `pick`: the colour it picks itself), of
 *  a placed one or of the city's own (src/editor/panels/cityStand.tsx) */
export function standItems(e: EntityBase, k: TradeKind, r: { colour: string; trade: TradeSet; stock: number; age: number }, pick: (slot: 0 | 1 | 2) => string | null): ReturnType<typeof section> {
  const t = r.trade;
  const put = (c: TradeSet, label: string) => setDataStep(e.id, 'trade', { ...t, ...c }, label);
  const names = k.colourNames ?? ['Colour', 'Second colour', 'Third colour'];
  const own = (slot: 0 | 1 | 2) => pick(slot) ?? k.colours[(['a', 'b', 'c'] as const)[slot]][0];
  const picked = !!(r.colour || t.b || t.c);
  return section('Stand', [
    k.colours.a.length > 0 && color(names[0], r.colour || own(0), (v) => setDataStep(e.id, 'colour', v, 'Stand colour')),
    k.colours.b.length > 0 && color(names[1], t.b || own(1), (v) => put({ b: v }, 'Stand colour')),
    k.colours.c.length > 0 && color(names[2], t.c || own(2), (v) => put({ c: v }, 'Stand colour')),
    picked ? button('Its own colours', () => {
        const st = useEditor.getState();
        st.pushHistory('Stand colour');
        st.updateEntity(e.id, { data: { ...e.data, colour: '', trade: { ...t, b: undefined, c: undefined } } });
      })
      : k.colours.a.length > 0 && note('With none picked, each stand takes one of its kind\'s colours by itself.'),
    k.stocks && slider('Goods left', t.stock ?? r.stock, [0, 1, 0.05], (v) => setData(e.id, 'trade', { ...t, stock: v }), { history: 'Goods left' }),
    k.chills && select('Chilled', t.chill === undefined ? '' : String(t.chill), [{ value: '', label: 'By itself' }, { value: '0', label: 'Not chilled' }, { value: '1', label: 'Cool' }, { value: '2', label: 'Cold, wet with beads' }, { value: '3', label: 'Iced, frosted' }],
      (v) => put({ chill: v === '' ? undefined : Number(v) }, 'Chilled')),
    slider('Age', t.age ?? r.age, [0, 1, 0.05], (v) => setData(e.id, 'trade', { ...t, age: v }), { history: 'Stand age' }),
    k.hours && toggle('Open all night', t.open === true, (on) => put({ open: on ? true : undefined }, 'Stand hours')),
  ]);
}
