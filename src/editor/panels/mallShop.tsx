// A shop of Chale City Mall's Properties, and the mall's own (their module: src/editor/modules/mallShops.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { openTables } from '../engine/Tables';
import { host } from '../host';
import { button, buttons, group, note, row, section, slider, toggle, type Items } from '../ui/panel/items';
import { setData, setDataStep } from '../ui/props';
import { MALL, SHOPS } from '../modules/mallShops';


export function mallShopPanel(e: EntityBase): Items {
  const m = host().mall(), inside = m?.shown ? '' : ' (drawn once you are within 60 m of a door)';
  if (e.id === MALL) return [group(e.name, [
    section('Hours', [
      slider('Shops open (hour)', Number(e.data.opens), [0, 12, 0.5], (v) => setData(e.id, 'opens', v), { history: 'Mall opens' }),
      slider('Shops shut (hour)', Number(e.data.shuts), [13, 24, 0.5], (v) => setData(e.id, 'shuts', v), { history: 'Mall shuts' }),
      note('Outside these hours the shutters are down and the lamps burn low. The walkways and the cinema stay open.', { tone: 'tip' }),
    ]),
    section('Inside', [
      row('Shops', String(SHOPS.length)),
      buttons(button('Go to the main door', () => { host().mall()?.view(-1); }), button('Prices', openTables, { title: 'The Tables window: mall-goods has what each trade sells and for how much' })),
      note(`Click a shop to pick it${inside}. The building itself is under Hand-built models.`),
    ]),
  ], { tone: 'selection', key: 'mall' })];
  const i = Number(e.data.i), s = SHOPS[i];
  return [group(e.name, [
    section('Shop', [
      row('Unit', s.id), row('Sells', s.trade), row('Slogan', s.slogan),
      toggle('Shut', !!e.data.shut, (v) => setDataStep(e.id, 'shut', v, v ? 'Shut shop' : 'Open shop'), { hint: 'Its shutter down whatever the hour' }),
      buttons(button('Go to it', () => { host().mall()?.view(i); }), button('Prices', openTables, { title: 'The Tables window: mall-goods has what each trade sells and for how much' })),
      note(`Its place, front and goods come from the mall's plan${inside}.`),
    ]),
  ], { tone: 'selection', key: 'mallshop' })];
}
