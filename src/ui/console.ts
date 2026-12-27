// The command line over the view (the ` key while playing; in the editor's build only: main.ts fetches this file then).
// It runs src/game/kit/commands.ts, finishes words with Tab, and keeps what was typed for the up key.
import './console.css';
import { complete, runLine } from '../game/kit/commands';

const KEY = 'accra.console';
export class Console {
  private readonly el = document.createElement('div');
  private readonly out = document.createElement('pre');
  private readonly line = document.createElement('input');
  private readonly offers = document.createElement('div');
  private past: string[] = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? '[]') as string[]; } catch { return []; } })();
  private at = this.past.length;
  private pick = -1;
  get open(): boolean { return !this.el.hidden; }

  constructor(over: HTMLElement, private readonly onOpen: (open: boolean) => void) {
    this.el.className = 'cmd'; this.el.hidden = true;
    this.el.setAttribute('role', 'dialog'); this.el.setAttribute('aria-label', 'Command line');
    this.out.setAttribute('aria-live', 'polite');
    this.line.type = 'text'; this.line.spellcheck = false; this.line.autocomplete = 'off'; this.line.setAttribute('aria-label', 'Command'); this.line.placeholder = 'help lists every command';
    this.offers.className = 'cmd-offers';
    const row = document.createElement('div'); row.className = 'cmd-row';
    const mark = document.createElement('span'); mark.textContent = '›';
    row.append(mark, this.line);
    this.el.append(this.out, this.offers, row);
    over.append(this.el);
    this.line.addEventListener('input', () => { this.pick = -1; this.offer(); });
    this.line.addEventListener('keydown', (e) => this.key(e));
    for (const t of ['keyup', 'keypress'] as const) this.line.addEventListener(t, (e) => e.stopPropagation());
  }
  toggle(on = !this.open): void {
    if (on === this.open) return;
    this.el.hidden = !on;
    this.onOpen(on);
    if (on) { this.line.value = ''; this.offer(); this.line.focus(); } else this.line.blur();
  }
  private key(e: KeyboardEvent): void {
    e.stopPropagation();
    if (e.code === 'Escape' || e.code === 'Backquote') { e.preventDefault(); this.toggle(false); return; }
    if (e.key === 'Tab') { e.preventDefault(); this.take(e.shiftKey ? -1 : 1); return; }
    if (e.key === 'ArrowUp' || e.key === 'ArrowDown') {
      e.preventDefault();
      this.at = Math.max(0, Math.min(this.past.length, this.at + (e.key === 'ArrowUp' ? -1 : 1)));
      this.line.value = this.past[this.at] ?? ''; this.pick = -1; this.offer();
      return;
    }
    if (e.key === 'Enter' && this.line.value.trim()) { const l = this.line.value; this.line.value = ''; this.offer(); void this.run(l); }
  }
  private words: string[] = [];
  private from = 0;
  private offer(): void {
    const c = this.line.value ? complete(this.line.value) : { from: 0, words: [] };
    this.words = c.words; this.from = c.from;
    this.paint();
  }
  private paint(): void {
    this.offers.replaceChildren(...this.words.map((w, i) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = w; b.className = i === this.pick ? 'on' : ''; b.tabIndex = -1;
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); this.pick = i - 1; this.take(1); }); return b; }));
  }
  private take(n: number): void {
    if (!this.words.length) return;
    this.pick = (this.pick + n + this.words.length) % this.words.length;
    const w = this.words[this.pick];
    this.line.value = this.line.value.slice(0, this.from) + (/\s/.test(w) && !w.startsWith('"') ? `"${w}"` : w);
    this.paint();
  }
  async run(l: string): Promise<{ ok: boolean; text: string }> {
    this.past = [...this.past.filter((x) => x !== l), l].slice(-60); this.at = this.past.length;
    try { localStorage.setItem(KEY, JSON.stringify(this.past)); } catch { /* private window */ }
    this.write(`› ${l}`, 'said');
    const r = await runLine(l);
    if (r.text) this.write(r.text, r.ok ? '' : 'bad');
    return r;
  }
  private write(t: string, cls: string): void {
    const d = document.createElement('div'); d.textContent = t; if (cls) d.className = cls;
    this.out.append(d);
    while (this.out.childElementCount > 200) this.out.firstElementChild!.remove();
    this.out.scrollTop = this.out.scrollHeight;
  }
}
