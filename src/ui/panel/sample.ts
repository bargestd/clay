// A panel tried without its game: what it shows and what answers it are the `sample` in its own file (src/game/kit/screens.ts). For the editor's Panels window and
// the playground; the game never has it.
import { fill, formula, on, textOf, type Row, type Scope, type Val } from '../../game/kit/panel/formula';
import { cell, tableOf } from '../../game/kit/tables';
import type { Sample } from '../../game/kit/screens';
import type { Env } from '../screens';
import type { Answer } from './rules';

export class Tried {
  readonly values: Map<string, Val>; readonly lists: Map<string, readonly Row[]>;
  /** what was pressed, told and asked, the last last */
  readonly log: string[] = [];
  /** `wake`: who shows it is told (Drawn.wake) */
  constructor(private readonly s: Sample | undefined, private readonly wake: (name: string) => void, private readonly pressed: (name: string, action: string, row?: string) => void = () => { /* nobody asks */ }) {
    this.values = new Map(Object.entries(s?.values ?? {})); this.lists = new Map(Object.entries(s?.lists ?? {}));
  }
  set(name: string, v: Val): void { if (this.values.get(name) === v) return; this.values.set(name, v); this.wake(`game.${name}`); }
  list(name: string, rows: readonly Row[]): void { this.lists.set(name, rows); this.wake(`game.${name}`); }
  private note(t: string): void { this.log.push(t); if (this.log.length > 50) this.log.shift(); }
  answer(message: string, value: Val, row: Row | undefined): Answer {
    const a = this.s?.answers?.[message]; if (!a) return { yes: true };
    const c: Scope = { read: (n) => (n === 'game.value' ? value : n.startsWith('game.') ? this.values.get(n.slice(5)) : undefined), rows: (n) => (n.startsWith('game.') ? this.lists.get(n.slice(5)) : tableOf(n.slice(6))?.rows.map((r) => ({ id: r.id, ...r.cells }))), cell, item: row };
    const yes = !a.yes || on(formula(a.yes).get(c)), words = yes ? a.words : a.no, out = { yes, words: words && fill(textOf(words), c) };
    // (all of them out of what was there before any was set)
    if (yes) for (const [n, v] of Object.entries(a.set ?? {}).map(([n, f]) => [n, formula(f).get(c)] as const)) this.set(n, v);
    return out;
  }
  /** what a panel is drawn with */
  env(more: Partial<Env> = {}): Env {
    return {
      value: (n) => this.values.get(n), given: (n) => this.values.has(n), list: (n) => this.lists.get(n), saves: () => [],
      press: (name, action, row) => { this.note(`${name || action}${row ? ` (${row})` : ''}`); this.pressed(name, action, row); },
      tell: (m, v, row) => { this.note(`told ${m}${v === undefined ? '' : `: ${String(v)}`}`); this.answer(m, v, row); },
      // (a moment, as a game far away would take)
      ask: async (m, v, row) => { this.note(`asked ${m}${v === undefined ? '' : `: ${String(v)}`}`); await new Promise((r) => setTimeout(r, 60)); return this.answer(m, v, row); },
      ...more,
    };
  }
}
