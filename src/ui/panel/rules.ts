// A panel's rules as they run (src/game/kit/screens.ts Rule: When, Only if, Do). A panel never changes money or anything else of the game's that matters by
// itself: it tells the game, or asks it and shows the answer. Steps go one after another; one that waits holds up only those after it.
import type { Move, Rule, Step } from '../../game/kit/screens';
import { behind, formula, on, type Row, type Scope, type Val } from '../../game/kit/panel/formula';
import { menuSays, type MenuSaid } from '../../sound/menu';
import type { Store, Place } from './store';

export interface Answer { yes: boolean; words?: string }
export interface Hands {
  store: Store;
  quiet: boolean;
  act(action: string): void;
  show(name: string, on: boolean): void;
  focus(name: string): void;
  move(name: string, m: Move): void;
  tell(message: string, v: Val, row: Row | undefined): void;
  ask(message: string, v: Val, row: Row | undefined): Promise<Answer>;
}
/** a rule that sets off itself, for ever: cut off, and said once */
const DEEP = 24;

export class Rules {
  private gone = false; private deep = 0; private said = false;
  private readonly timers: number[] = [];
  constructor(private readonly h: Hands) {}
  run(r: Rule, where: Place): void {
    if (this.gone || (r.if && !on(formula(r.if).get(where.scope)))) return;
    if (this.deep >= DEEP) { if (!this.said) { this.said = true; console.warn('a panel\'s rules set each other off without an end (When … Do)'); } return; }
    this.deep++;
    // (a row's values are those of the moment it was pressed: by the time an answer is there the row may show another)
    try { void this.steps(r.do, { ...where.scope }); } finally { this.deep--; }
  }
  every(r: Rule, where: Place): void { this.timers.push(window.setInterval(() => { if (!where.out) this.run(r, where); }, Math.max(0.05, r.secs ?? 1) * 1000)); }
  end(): void { this.gone = true; for (const t of this.timers) clearInterval(t); for (const [t, f] of this.waits) { clearTimeout(t); f(); } this.waits.clear(); }
  private readonly waits = new Map<number, () => void>();

  /** done at once as far as nothing waits, so what is set is there for the next line */
  private steps(list: readonly Step[], s: Scope): Promise<void> | void {
    for (let i = 0; i < list.length; i++) {
      if (this.gone) return;
      const w = this.one(list[i], s);
      if (w) return w.then(() => this.steps(list.slice(i + 1), s));
    }
  }
  private one(t: Step, s: Scope): Promise<void> | void {
    const h = this.h, row = (): Row | undefined => (t.row ? h.store.rowOf(t.row.replace(/^panel\./, '')) : s.item), v = (f: string | undefined): Val => (f ? formula(f).get(s) : undefined), name = t.name ?? '';
    switch (t.do) {
      case 'set': h.store.put(behind(name, s), v(t.to)); return;
      case 'open': h.act(`open:${name}`); return;
      case 'close': h.act(name ? `close:${name}` : 'close'); return;
      case 'show': h.show(name, true); return;
      case 'hide': h.show(name, false); return;
      case 'sound': if (!h.quiet) menuSays(name as MenuSaid); return;
      case 'wait': return new Promise((r) => { const n = window.setTimeout(() => { this.waits.delete(n); r(); }, (t.secs ?? 0) * 1000); this.waits.set(n, r); });
      case 'tell': h.tell(name, v(t.to), row()); return;
      case 'ask': return h.ask(name, v(t.to), row()).then((a) => {
        if (this.gone) return;
        if (t.into) h.store.put(behind(t.into, s), a.yes); if (t.say) h.store.put(behind(t.say, s), a.words ?? '');
        return this.steps((a.yes ? t.then : t.else) ?? [], s);
      });
      case 'if': return this.steps((on(v(t.is)) ? t.then : t.else) ?? [], s);
      case 'focus': h.focus(name); return;
      case 'move': if (t.how) h.move(name, t.how); return;
      case 'act': h.act(name); return;
    }
  }
}
