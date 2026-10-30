// A small panel kit for the playgrounds and any game's dev tools: sections of sliders (with their numbers), switches,
// choices, buttons and read-outs, in plain DOM so it carries no framework with it. Opaque panels over the canvas (a
// blurred backdrop costs the canvas a compositing pass every frame).
import './panel.css';

export interface SliderOpts { label: string; min: number; max: number; step?: number; value: number; unit?: string; doc?: string; onChange: (v: number) => void }
export interface ToggleOpts { label: string; value: boolean; doc?: string; onChange: (v: boolean) => void }
export interface SelectOpts<T extends string> { label: string; options: readonly (T | { value: T; label: string })[]; value: T; doc?: string; onChange: (v: T) => void }

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, text?: string): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== undefined) e.textContent = text;
  return e;
};

const fmt = (v: number, step: number) => {
  const d = step >= 1 ? 0 : Math.min(4, Math.ceil(-Math.log10(step)));
  return v.toFixed(d);
};

export class Section {
  readonly root: HTMLElement;
  readonly body: HTMLElement;
  constructor(parent: HTMLElement, title: string, open = true) {
    this.root = el('section', 'pp-section' + (open ? '' : ' pp-closed'));
    const head = el('button', 'pp-head', title);
    head.type = 'button';
    head.onclick = () => this.root.classList.toggle('pp-closed');
    this.body = el('div', 'pp-body');
    this.root.append(head, this.body);
    parent.append(this.root);
  }

  slider(o: SliderOpts): { set(v: number): void; get(): number } {
    const step = o.step ?? (o.max - o.min) / 100;
    const row = el('label', 'pp-row');
    const name = el('span', 'pp-label', o.label);
    if (o.doc) row.title = o.doc;
    const range = el('input', 'pp-range');
    range.type = 'range';
    range.min = String(o.min);
    range.max = String(o.max);
    range.step = String(step);
    range.value = String(o.value);
    const num = el('input', 'pp-num');
    num.type = 'number';
    num.step = String(step);
    num.value = fmt(o.value, step);
    const unit = el('span', 'pp-unit', o.unit ?? '');
    const set = (v: number, fire: boolean) => {
      range.value = String(v);
      num.value = fmt(v, step);
      if (fire) o.onChange(v);
    };
    range.oninput = () => set(Number(range.value), true);
    num.onchange = () => { const v = Number(num.value); if (Number.isFinite(v)) set(v, true); };
    row.append(name, range, num, unit);
    this.body.append(row);
    return { set: (v) => set(v, false), get: () => Number(range.value) };
  }

  toggle(o: ToggleOpts): { set(v: boolean): void } {
    const row = el('label', 'pp-row pp-toggle');
    if (o.doc) row.title = o.doc;
    const box = el('input');
    box.type = 'checkbox';
    box.checked = o.value;
    box.onchange = () => o.onChange(box.checked);
    row.append(box, el('span', 'pp-label', o.label));
    this.body.append(row);
    return { set: (v) => { box.checked = v; } };
  }

  select<T extends string>(o: SelectOpts<T>): { set(v: T): void } {
    const row = el('label', 'pp-row');
    if (o.doc) row.title = o.doc;
    const s = el('select', 'pp-select');
    for (const opt of o.options) {
      const [value, label] = typeof opt === 'string' ? [opt, opt] : [opt.value, opt.label];
      const e = el('option', undefined, label);
      e.value = value;
      s.append(e);
    }
    s.value = o.value;
    s.onchange = () => o.onChange(s.value as T);
    row.append(el('span', 'pp-label', o.label), s);
    this.body.append(row);
    return { set: (v) => { s.value = v; } };
  }

  button(label: string, onClick: () => void, cls = ''): HTMLButtonElement {
    const b = el('button', 'pp-button ' + cls, label);
    b.type = 'button';
    b.onclick = onClick;
    let row = this.body.lastElementChild as HTMLElement | null;
    if (!row || !row.classList.contains('pp-buttons')) {
      row = el('div', 'pp-buttons');
      this.body.append(row);
    }
    row.append(b);
    return b;
  }

  /** a line of buttons that starts afresh (the next button goes on a new line) */
  break(): void {
    this.body.append(el('div', 'pp-break'));
  }

  readout(label: string): { set(text: string): void } {
    const row = el('div', 'pp-row pp-readout');
    const v = el('span', 'pp-value', '-');
    row.append(el('span', 'pp-label', label), v);
    this.body.append(row);
    return { set: (t) => { v.textContent = t; } };
  }

  note(text: string): HTMLElement {
    const n = el('p', 'pp-note', text);
    this.body.append(n);
    return n;
  }

  table(head: string[]): { rows(r: (string | number)[][]): void } {
    const t = el('table', 'pp-table');
    const tr = el('tr');
    for (const h of head) tr.append(el('th', undefined, h));
    const thead = el('thead');
    thead.append(tr);
    const tbody = el('tbody');
    t.append(thead, tbody);
    this.body.append(t);
    return {
      rows: (r) => {
        tbody.replaceChildren(...r.map((row) => {
          const e = el('tr');
          for (const c of row) e.append(el('td', undefined, String(c)));
          return e;
        }));
      },
    };
  }
}

export class Panel {
  readonly root: HTMLElement;
  readonly scroll: HTMLElement;
  constructor(parent: HTMLElement, title: string, sub?: string) {
    this.root = el('aside', 'pp-panel');
    const head = el('header', 'pp-title');
    // (back to the playgrounds' home: the one a page names, <meta name="playground-home" content="/...">, as a game's list
    // of all its playgrounds; else the engine's own, index.html beside the page)
    const home = document.querySelector<HTMLMetaElement>('meta[name="playground-home"]')?.content ?? 'index.html';
    const a = el('a', 'pp-home', '\u2190 All playgrounds') as HTMLAnchorElement;
    a.href = home;
    head.append(a);
    head.append(el('h1', undefined, title));
    if (sub) head.append(el('p', undefined, sub));
    this.scroll = el('div', 'pp-scroll');
    this.root.append(head, this.scroll);
    parent.append(this.root);
  }
  section(title: string, open = true): Section {
    return new Section(this.scroll, title, open);
  }
  clear(): void {
    this.scroll.replaceChildren();
  }
}
