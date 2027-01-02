// One panel drawn alone out of its file, with the same few values each time: tools/panelcheck.mjs opens this page on two copies of the code, as it was and as it is,
// and holds the pictures against each other. It uses only what both have.
import { drawScreen } from '../../src/ui/screens';
import { setScreens, THEME0 } from '../../src/game/kit/screens';

const VALUES: Record<string, unknown> = { speed: 42, hour: '14:20', place: 'The harbour', energy: 0.62, driving: 1, photo: 1, 'quality.by': 'your own choice', shop: 'The shop', cash: '350', note: 'Bought', i1: 'One   5', i2: 'Two   12', i3: 'Three   30', i4: '', i5: '', i6: '', title: 'A title', says: 'Some words', k: 0.4 };
const SAVES = [{ slot: 'auto', at: 1.7e12, place: 'The harbour' }, { slot: 'Save 1', at: 1.69e12, place: 'The hill' }];
(window as unknown as { draw: unknown }).draw = async (all: never[], s: never, t: object) => {
  setScreens(all, t as never); const over = document.getElementById('over')!; over.replaceChildren();
  const d = drawScreen(s, { ...THEME0, ...t } as never, { quiet: true, value: (n: string) => VALUES[n] as never, press: () => { /* a picture */ }, saves: () => SAVES as never, drop: () => { /* nor here */ } });
  over.append(d.el); d.refresh(); await document.fonts.ready; await new Promise((r) => setTimeout(r, 250)); return over.querySelectorAll('[data-part]').length;
};
