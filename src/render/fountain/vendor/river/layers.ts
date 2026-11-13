// The river tool's entities as Clay manages them (flight-sim/src/sculptor): the Layers panel's rows (ui/LayerRow.tsx:
// an icon, the name, an eye to hide or show, a padlock to lock or free, a bin to delete; a click selects, a
// double-click on the name renames) and the right-click menu of the selection (state/selectionMenu.ts: Hidden, Locked,
// Rename, Frame, Delete). Rivers each a row; the rocks a folder of rows, its eye and padlock for all of them. The
// icons are Clay's (lucide's eye, eye-off, lock, lock-open, trash-2, chevrons; its own meander and rock glyphs). What
// they do is the host's (the editor), each an undoable change.

export interface LayerItem { id: string; kind: 'river' | 'rock'; name: string; visible: boolean; locked: boolean }

export interface LayerHost {
  items(): { rivers: LayerItem[]; rocks: LayerItem[] };
  selected(): string | null;
  select(id: string | null): void;
  setVisible(ids: string[], v: boolean): void;
  setLocked(ids: string[], v: boolean): void;
  rename(id: string, name: string): void;
  remove(id: string): void;
  frameOn(id: string): void;
}

const svg = (body: string, size = 14) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${body}</svg>`;
const ICON = {
  river: svg('<path d="M8 2c-4 4 4 6 0 10s4 6 0 10"/><path d="M16 2c-4 4 4 6 0 10s4 6 0 10"/>', 15),
  rock: svg('<path d="M3 17l4-9 6-3 6 6-2 9H5z"/><path d="M7 8l4 4 2-7M11 12l-6 8M13 5l6 6"/>', 15),
  eye: svg('<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>'),
  eyeOff: svg('<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>'),
  lock: svg('<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>'),
  unlock: svg('<rect width="18" height="11" x="3" y="11" rx="2" ry="2"/><path d="M7 11V7a5 5 0 0 1 9.9-1"/>'),
  trash: svg('<path d="M3 6h18"/><path d="M19 6v14c0 1-1 2-2 2H7c-1 0-2-1-2-2V6"/><path d="M8 6V4c0-1 1-2 2-2h4c1 0 2 1 2 2v2"/><line x1="10" x2="10" y1="11" y2="17"/><line x1="14" x2="14" y1="11" y2="17"/>'),
  right: svg('<path d="m9 18 6-6-6-6"/>', 13),
  down: svg('<path d="m6 9 6 6 6-6"/>', 13),
  check: svg('<path d="M20 6 9 17l-5-5"/>', 13),
};

// Clay's colours (sculptor/styles.css): the accent for the selection, the danger red for delete
const CSS = `
.rvl-list { padding: 2px 0 4px; font: 11px/1.3 var(--font-family, -apple-system, sans-serif); color: var(--text-color, #ebebeb); user-select: none; }
.rvl-row { display: flex; align-items: center; gap: 5px; padding: 3px 6px 3px 4px; cursor: pointer; border-radius: 3px; }
.rvl-row:hover { background: rgba(255,255,255,0.06); }
.rvl-row.rvl-sel { background: rgba(240,104,8,0.26); }
.rvl-row.rvl-sel:hover { background: rgba(240,104,8,0.18); }
.rvl-row.rvl-off .rvl-name, .rvl-row.rvl-off .rvl-icon { opacity: 0.42; }
.rvl-row.rvl-child { padding-left: 22px; }
.rvl-twisty { width: 13px; display: inline-flex; flex: none; opacity: 0.7; }
.rvl-icon { display: inline-flex; flex: none; opacity: 0.85; }
.rvl-name { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
/* (lil-gui styles every button and input in its panel: these win over it) */
.lil-gui .rvl-name input { width: 100%; height: auto; box-sizing: border-box; font: inherit; color: inherit; background: #111; border: 1px solid #f06808; border-radius: 2px; padding: 1px 3px; outline: none; }
.lil-gui .rvl-btn, .rvl-btn { background: none; border: none; cursor: pointer; opacity: 0.55; color: inherit; display: inline-flex; align-items: center; padding: 2px; margin: 0; flex: none; width: auto; height: auto; min-width: 0; line-height: 0; border-radius: 3px; }
.lil-gui .rvl-btn:hover { background: none; }
.lil-gui .rvl-btn:hover, .rvl-btn:hover { opacity: 1; }
.lil-gui .rvl-btn.rvl-on { opacity: 0.95; color: #ff9147; }
.lil-gui .rvl-del:hover { color: #d9523f; opacity: 1; }
.rvl-empty { padding: 4px 8px; opacity: 0.55; }
.rvl-menu { position: fixed; z-index: 30; min-width: 196px; padding: 4px 0; background: #262626; border: 1px solid #3c3c3c; border-radius: 6px; box-shadow: 0 8px 24px rgba(0,0,0,0.45);
  font: 12px/1.3 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #d7d7d5; user-select: none; }
.rvl-menu-title { padding: 4px 12px 6px; color: #8f8f8d; font-size: 11px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 260px; }
.rvl-menu-sep { height: 1px; margin: 4px 0; background: #3c3c3c; }
.rvl-item { display: flex; align-items: center; gap: 8px; padding: 5px 12px; cursor: pointer; white-space: nowrap; }
.rvl-item:hover { background: #3f3f3f; color: #f2f2f0; }
.rvl-item-mark { width: 13px; display: inline-flex; flex: none; }
.rvl-item-label { flex: 1; }
.rvl-item-key { color: #8f8f8d; font-size: 11px; margin-left: 12px; }
.rvl-item-danger { color: #d9523f; }
.rvl-item-danger:hover { color: #ff7a66; }
`;
let styled = false;
function style(): void {
  if (styled) return;
  styled = true;
  const el = document.createElement('style');
  el.textContent = CSS;
  document.head.appendChild(el);
}

const el = (tag: string, cls: string, html = ''): HTMLElement => { const e = document.createElement(tag); e.className = cls; e.innerHTML = html; return e; };

/** the rows: rebuilt only when something they show has changed */
export class LayersPanel {
  private readonly root: HTMLDivElement;
  private key = '';
  private rocksOpen = false;
  private naming: string | null = null;

  constructor(parent: HTMLElement, private readonly host: LayerHost) {
    style();
    this.root = el('div', 'rvl-list') as HTMLDivElement;
    parent.appendChild(this.root);
  }

  refresh(): void {
    const { rivers, rocks } = this.host.items(), sel = this.host.selected();
    const key = JSON.stringify([rivers, rocks, sel, this.rocksOpen, this.naming]);
    if (key === this.key) return;
    this.key = key;
    this.root.replaceChildren();
    if (!rivers.length && !rocks.length) this.root.appendChild(el('div', 'rvl-empty', 'nothing yet: draw a river (D)'));
    for (const it of rivers) this.root.appendChild(this.row(it, sel === it.id));
    if (rocks.length) {
      // the rocks: a folder; its eye and padlock for all of them (all shown or hidden as one)
      const allHidden = rocks.every((k) => !k.visible), allLocked = rocks.every((k) => k.locked);
      const g = el('div', `rvl-row${allHidden ? ' rvl-off' : ''}`);
      g.append(el('span', 'rvl-twisty', this.rocksOpen ? ICON.down : ICON.right), el('span', 'rvl-icon', ICON.rock), el('span', 'rvl-name', `Rocks (${rocks.length})`));
      g.append(this.button(allHidden ? ICON.eyeOff : ICON.eye, allHidden ? 'Show all' : 'Hide all', () => this.host.setVisible(rocks.map((k) => k.id), allHidden)));
      g.append(this.button(allLocked ? ICON.lock : ICON.unlock, allLocked ? 'Unlock all' : 'Lock all', () => this.host.setLocked(rocks.map((k) => k.id), !allLocked), allLocked));
      g.addEventListener('click', () => { this.rocksOpen = !this.rocksOpen; this.refresh(); });
      this.root.appendChild(g);
      if (this.rocksOpen) for (const it of rocks) this.root.appendChild(this.row(it, sel === it.id, true));
    }
  }

  private button(icon: string, title: string, run: () => void, on = false, cls = ''): HTMLButtonElement {
    const b = el('button', `rvl-btn${on ? ' rvl-on' : ''}${cls}`, icon) as HTMLButtonElement;
    b.title = title;
    b.addEventListener('click', (e) => { e.stopPropagation(); run(); });
    b.addEventListener('dblclick', (e) => e.stopPropagation());
    return b;
  }

  private row(it: LayerItem, selected: boolean, child = false): HTMLElement {
    const r = el('div', `rvl-row${selected ? ' rvl-sel' : ''}${it.visible ? '' : ' rvl-off'}${child ? ' rvl-child' : ''}`);
    if (!child) r.appendChild(el('span', 'rvl-twisty'));
    r.appendChild(el('span', 'rvl-icon', it.kind === 'river' ? ICON.river : ICON.rock));
    const name = el('span', 'rvl-name');
    name.title = it.name;
    if (this.naming === it.id) {
      const input = document.createElement('input');
      input.value = it.name;
      let done = false;
      const finish = (keep: boolean) => { if (done) return; done = true; this.naming = null; if (keep) this.host.rename(it.id, input.value); this.refresh(); };
      input.addEventListener('keydown', (e) => { e.stopPropagation(); if (e.key === 'Enter') finish(true); if (e.key === 'Escape') finish(false); });
      input.addEventListener('blur', () => finish(true));
      input.addEventListener('click', (e) => e.stopPropagation());
      name.appendChild(input);
      queueMicrotask(() => { input.focus(); input.select(); });
    } else name.textContent = it.name;
    r.appendChild(name);
    r.appendChild(this.button(it.visible ? ICON.eye : ICON.eyeOff, it.visible ? 'Hide' : 'Show', () => this.host.setVisible([it.id], !it.visible)));
    r.appendChild(this.button(it.locked ? ICON.lock : ICON.unlock, it.locked ? 'Unlock' : 'Lock', () => this.host.setLocked([it.id], !it.locked), it.locked));
    r.appendChild(this.button(ICON.trash, 'Delete layer', () => this.host.remove(it.id), false, ' rvl-del'));
    r.addEventListener('click', () => this.host.select(it.id));
    // (a river's name: renamed in place; any row: framed)
    r.addEventListener('dblclick', (e) => {
      if (it.kind === 'river' && (e.target as HTMLElement).closest('.rvl-name')) { this.naming = it.id; this.refresh(); } else this.host.frameOn(it.id);
    });
    return r;
  }
}

/** the menu a right-click on a river or rock opens: Clay's selection menu, its sections apart */
export class EntityMenu {
  private root: HTMLDivElement | null = null;
  get isOpen(): boolean { return this.root !== null; }

  open(x: number, y: number, it: LayerItem, host: LayerHost): void {
    style();
    this.close();
    const m = (this.root = el('div', 'rvl-menu') as HTMLDivElement);
    const noun = it.kind === 'river' ? 'river' : 'rock';
    m.appendChild(el('div', 'rvl-menu-title', it.name));
    const item = (label: string, run: () => void, opts: { check?: boolean; key?: string; danger?: boolean } = {}) => {
      const row = el('div', `rvl-item${opts.danger ? ' rvl-item-danger' : ''}`);
      row.append(el('span', 'rvl-item-mark', opts.check ? ICON.check : ''), el('span', 'rvl-item-label', label));
      if (opts.key) row.appendChild(el('span', 'rvl-item-key', opts.key));
      row.addEventListener('click', () => { this.close(); run(); });
      m.appendChild(row);
    };
    const sep = () => m.appendChild(el('div', 'rvl-menu-sep'));
    sep();
    item('Hidden', () => host.setVisible([it.id], !it.visible), { check: !it.visible });
    item('Locked', () => host.setLocked([it.id], !it.locked), { check: it.locked });
    if (it.kind === 'river') item(`Rename “${it.name}”…`, () => { const n = window.prompt('Layer name', it.name); if (n !== null) host.rename(it.id, n); });
    sep();
    item(`Frame ${noun}`, () => host.frameOn(it.id));
    sep();
    item(`Delete ${noun}`, () => host.remove(it.id), { key: 'Del', danger: true });
    m.addEventListener('pointerdown', (e) => e.stopPropagation());
    m.addEventListener('contextmenu', (e) => e.preventDefault());
    document.body.appendChild(m);
    // (kept on the screen: opened up or to the left where it would run off)
    const r = m.getBoundingClientRect();
    m.style.left = `${Math.max(4, Math.min(x, window.innerWidth - r.width - 4))}px`;
    m.style.top = `${Math.max(4, y + r.height > window.innerHeight - 4 ? y - r.height : y)}px`;
  }

  close(): void { this.root?.remove(); this.root = null; }
}
