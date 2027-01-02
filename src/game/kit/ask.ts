// A question put to the player while the game goes on: what it is about, and what may be done, one line each, chosen with its number (1 to 9), or on a gamepad with the cross up and
// down and A. Nothing stops for it: they walk on and it goes by itself (whoever asked takes it away). One at a time. (Kobina, 2 Jan 2027: "I wan to be asked what to do when I get to
// the dock".) Drawn as the game's own panels are (src/ui/screens.ts, the theme's colours, the menus' sounds); while it is there its keys are its own, and nothing else hears them
// (src/game/input.ts `asks`).
//
// Cost: nothing but while one is there, and then nothing a frame: its elements are made as it opens. (TypeScript: the page's elements and keys.)
import { drawScreen, type Drawn } from '../../ui/screens';
import { menuSays } from '../../sound/menu';
import type { GameInput } from '../input';
import { themeNow, type Part } from './screens';

export interface Choice { label: string; /** quieter, after it: where it is, what it costs */ more?: string; do(): void }
export interface Question { title: string; choices: readonly Choice[] }

export class Ask {
  private drawn: Drawn | null = null;
  private q: Question | null = null;
  private at = 0;
  constructor(private readonly input: GameInput, /** the view it is drawn over */ private readonly over: HTMLElement) {}

  /** what is asked now */
  get now(): Question | null { return this.q; }
  /** the keys and the gamepad are the player's: no menu is open, and it is the game's view that is looked at */
  get live(): boolean { return this.input.enabled; }

  put(q: Question): void {
    if (this.q === q) return;
    this.away(false);
    const list = q.choices.slice(0, 9);
    this.q = q; this.at = 0;
    const lines: Part[] = list.map((c, i) => ({ kind: 'button', name: String(i), text: c.label, w: 290 }));
    const d = this.drawn = drawScreen({ screen: 'ask', at: 'right', away: 24, parts: [{ kind: 'box', fill: 'panel', pad: 14, gap: 6, parts: [{ kind: 'text', text: q.title, bold: true }, ...lines] }] }, themeNow(),
      { value: () => undefined, saves: () => [], press: (name) => this.choose(Number(name)) });
    d.el.classList.add('gs-ask'); d.el.setAttribute('role', 'group'); d.el.setAttribute('aria-label', q.title);
    list.forEach((c, i) => {
      const b = d.at.get(`0.${i + 1}`) as HTMLButtonElement, key = document.createElement('kbd');
      // (never the focus's: a press of Space there would be a choice and a jump)
      key.textContent = String(i + 1); b.tabIndex = -1; b.prepend(key); b.addEventListener('pointerdown', (e) => e.preventDefault());
      if (c.more) { const m = document.createElement('small'); m.textContent = c.more; b.append(m); }
    });
    this.over.append(d.el);
    this.input.asks = (code) => this.hears(code);
    this.mark(this.input.padded);
    menuSays('open');
  }
  /** gone again, `said`: to be heard */
  away(said = true): void {
    if (!this.q) return;
    this.q = null; this.input.asks = null; this.drawn?.el.remove(); this.drawn = null;
    if (said) menuSays('shut');
  }

  private mark(on: boolean): void { this.q?.choices.forEach((_, i) => this.drawn?.at.get(`0.${i + 1}`)?.classList.toggle('gs-on', on && i === this.at)); }
  /** a key's code, or a gamepad's 'PadUp', 'PadDown', 'PadA': true where it was the question's */
  private hears(code: string): boolean {
    const n = Math.min(9, this.q?.choices.length ?? 0), k = /^(?:Digit|Numpad)([1-9])$/.exec(code);
    if (k) { if (Number(k[1]) <= n) this.choose(Number(k[1]) - 1); return true; }
    if (code === 'PadUp' || code === 'PadDown') { this.at = (this.at + (code === 'PadUp' ? n - 1 : 1)) % n; this.mark(true); menuSays('move'); return true; }
    if (code === 'PadA') { this.choose(this.at); return true; }
    return false;
  }
  private choose(i: number): void {
    const c = this.q?.choices[i];
    if (!c) return;
    this.away(false); menuSays('choose');
    c.do();
  }
}
