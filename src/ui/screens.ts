// Draws the game's panels and menus (src/game/kit/screens.ts says what they are) as plain page elements over the view.
// The same code draws a panel in the game and in the editor's Panels window, given what it needs to know by `Env`.
//
// Cost: a panel's elements are made when it is first shown. After that each part is worked out again only when something it reads changes, once before the
// next picture (./panel/store.ts); the few values the engine alone has are looked at ten times a second by who shows it (`poll`), and only those on the
// panel. A picture's own work is done only while a dial or a number is on its way (./panel/beat.ts). Nothing with none showing.
import './screens.css';
import { isMenu, mouseOf, pieceOf, stillOf, STRETCHES, type Part, type Rule, type ScreenFile, type Size, type Theme, type When } from '../game/kit/screens';
import { behind, fill, formula, givenOf, nameKey, num, on, put, say, textOf, type Row, type Scope, type Val } from '../game/kit/panel/formula';
import { getParam, setParam } from '../game/params';
import { PARAM_BY_KEY } from '../game/graph/params';
import { setSetting, setting, settingOf } from '../game/kit/settings';
import { keyText } from '../game/kit/keys';
import { keyList } from './keys';
import { slotName, type SaveFile } from '../game/kit/saves';
import { heard } from '../sound/menu';
import { calm, frames, unframed } from './panel/beat';
import { colour, fileAt, lookOf, Looks } from './panel/look';
import { play } from './panel/move';
import { List } from './panel/rows';
import { Rules, type Answer } from './panel/rules';
import { Place, Store } from './panel/store';

export { DOWN, LEFT, nearest, nudge, RIGHT, scrollerOf, stopsOf, tabsOf, UP } from './panel/focus';

export interface Env {
  /** only a picture of the panel: it makes no sound, and its rules rest */
  quiet?: boolean;
  value(name: string): Val;
  /** whether the game gave the value (then a change is told: Drawn.wake), a list it gave */
  given?(name: string): boolean;
  list?(name: string): readonly Row[] | undefined;
  /** `row`: of a list, its id */
  press(name: string, action: string, row?: string): void;
  tell?(message: string, v: Val, row: Row | undefined): void;
  ask?(message: string, v: Val, row: Row | undefined): Promise<Answer>;
  saves(): SaveFile[];
  drop?(slot: string): void;
  /** it is a narrow view: the parts' `narrow` counts */
  narrow?: boolean;
  /** something on it can only be looked at, from now on (Drawn.poll) */
  asks?(): void;
}
export interface Drawn {
  el: HTMLElement;
  /** everything looked at now, by one whose Env does not tell of its changes */
  refresh(): void;
  /** the part's own element by where it is in the file */ at: Map<string, HTMLElement>;
  /** a value or a list of the game's changed ('game.cash'; '': all) */
  wake(name: string): void;
  /** the engine's own values on it looked at, where there are any (`asks`) */
  poll(): void; readonly asks: boolean;
  store: Store;
  /** the part that has the keys first */
  start: HTMLElement | null;
  /** it goes: its closing rules, its way out, then off the page */
  leave(): void;
  /** gone at once, without a word: it is drawn again */
  drop(): void;
}

const mk = (tag: string, cls: string): HTMLElement => { const e = document.createElement(tag); e.className = cls; return e; };

/** a setting or a game value by a part's `bind` */
interface Dial { label: string; min: number; max: number; step: number; unit: string; options?: string[]; get(): number; set(v: number): void }
export function dialOf(bind: string | undefined): Dial | null {
  const k = bind?.slice(bind.indexOf(':') + 1) ?? '';
  if (bind?.startsWith('set:')) { const s = settingOf(k); return s ? { label: s.label, min: s.min ?? 0, max: s.max ?? 1, step: s.step ?? 1, unit: s.unit ?? '', options: s.options, get: () => setting(k), set: (v) => void setSetting(k, v) } : null; }
  if (bind?.startsWith('value:')) { const p = PARAM_BY_KEY.get(k); return p ? { label: p.label, min: p.min, max: p.max, step: p.step, unit: p.unit, get: () => getParam(k), set: (v) => void setParam(k, v) } : null; }
  return null;
}
/** a panel given the game's look, and its menus' sounds (`quiet`: a picture of one, in the editor) */
export function dress(el: HTMLElement, t: Theme, quiet = false): void {
  if (!quiet) heard(el);
  for (const [k, v] of Object.entries({ font: t.font, ink: t.ink, panel: t.panel, soft: t.soft, accent: t.accent, onaccent: t.onAccent, round: `${t.round}px`, text: `${t.text}px`, outline: t.outline })) el.style.setProperty(`--gs-${k}`, v);
}

/** what is pressed or set by itself: a button or a row holds none of these */
const ACTS = new Set(['button', 'slider', 'switch', 'choice', 'saves', 'keys', 'input', 'tabs', 'list', 'page']);
const acts = (ps: readonly Part[] | undefined): boolean => !!ps?.some((p) => ACTS.has(p.kind) || p.logic?.some((r) => r.when === 'press') || acts(p.parts) || (p.kind === 'piece' && acts(pieceOf(p.piece)?.parts)));
const listsOf = (ps: readonly Part[] | undefined, out: [string, string][] = [], deep = 0): [string, string][] => { for (const p of ps ?? []) { if (p.kind === 'list' && p.pick && p.rows) out.push([p.pick.replace(/^panel\./, ''), nameKey(p.rows)]); listsOf(p.parts, out, deep); if (p.kind === 'piece' && deep < 8) listsOf(pieceOf(p.piece)?.parts, out, deep + 1); } return out; };
/** pinned to where; and which way it is moved to sit there */
const PIN: Record<string, [css: string, over: string]> = {
  'top left': ['left:L;top:T', '0 0'], top: ['left:50%;top:T', '-50% 0'], 'top right': ['right:R;top:T', '0 0'], left: ['left:L;top:50%', '0 -50%'], middle: ['left:50%;top:50%', '-50% -50%'], right: ['right:R;top:50%', '0 -50%'],
  'bottom left': ['left:L;bottom:B', '0 0'], bottom: ['left:50%;bottom:B', '-50% 0'], 'bottom right': ['right:R;bottom:B', '0 0'], whole: ['left:L;right:R;top:T;bottom:B', '0 0'],
  'across top': ['left:L;right:R;top:T', '0 0'], 'across middle': ['left:L;right:R;top:50%', '0 -50%'], 'across bottom': ['left:L;right:R;bottom:B', '0 0'], 'down left': ['left:L;top:T;bottom:B', '0 0'], 'down middle': ['left:50%;top:T;bottom:B', '-50% 0'], 'down right': ['right:R;top:T;bottom:B', '0 0'],
};
const SIT = { start: 'start', middle: 'center', end: 'end', spread: 'space-between' } as const, LEVEL = { top: 'start', middle: 'center', bottom: 'end', spread: 'space-between', fill: 'stretch' } as const;
const SVG = 'http://www.w3.org/2000/svg';
const svg = (tag: string, at: Record<string, string | number>): SVGElement => { const e = document.createElementNS(SVG, tag); for (const [k, v] of Object.entries(at)) e.setAttribute(k, String(v)); return e; };

/** where a part is made: among what, in which place, its names' beginning in a piece */
interface In { w: Place; way: Part['way'] | 'root'; sit?: Part['sit']; pre: string; deep: string[] }

/** `was`: the panel's own values as they were, where it is drawn again */
export function drawScreen(s: ScreenFile, t: Theme, env: Env, was?: ReadonlyMap<string, Val>): Drawn {
  const still = stillOf(s), menu = isMenu(s), root = mk('div', `gs-root ${still ? 'gs-hold' : menu ? 'gs-free' : ''}`), at = new Map<string, HTMLElement>(), looks = new Looks(t);
  const st = new Store(env, s, [...listsOf(s.parts)]), quiet = !!env.quiet, byName = new Map<string, HTMLElement>(), moving: ((dt: number) => boolean)[] = [];
  let first: HTMLElement | null = null, opened = false;
  if (was) for (const [k, v] of was) if (st.own.has(k)) st.own.set(k, v);
  root.dataset.at = s.at; root.dataset.screen = s.screen;
  root.style.setProperty('--gs-away', `${s.away ?? 24}px`);
  root.style.setProperty('--gs-dim', String(s.dim ?? 0));
  dress(root, t, env.quiet);
  if (s.text) root.style.setProperty('--gs-text', `${s.text}px`);
  if (menu && (still || mouseOf(s))) { root.setAttribute('role', 'dialog'); if (still) root.setAttribute('aria-modal', 'true'); root.setAttribute('aria-label', s.title ?? s.screen); }

  const show = (name: string, v: boolean): void => st.set(`~${name}`, v);
  const rules = new Rules({
    store: st, quiet, act: (a) => env.press('', a), show,
    focus: (n) => byName.get(n)?.focus(), move: (n, m) => { const e = byName.get(n); if (e) play(e, m, 'change', t); },
    tell: (m, v, row) => env.tell?.(m, v, row), ask: async (m, v, row) => env.ask?.(m, v, row) ?? { yes: false },
  });
  const run = (list: Rule[] | undefined, when: When, w: Place): void => { if (!quiet && list) for (const r of list) if (r.when === when) rules.run(r, w); };
  const endings: (() => void)[] = [], openings: (() => void)[] = [];
  /** the rules that set themselves off */
  const arm = (list: Rule[] | undefined, w: Place): void => {
    if (quiet || !list) return;
    for (const r of list) {
      if (r.when === 'every') rules.every(r, w);
      else if (r.when === 'open') openings.push(() => rules.run(r, w));
      else if (r.when === 'close') endings.push(() => rules.run(r, w));
      // (so as it opens is not become so, but for what was never otherwise: it counts as the panel opens)
      else if (r.when === 'true' && r.is) { const f = formula(r.is); openings.push(() => st.watch(w, f.names, (c) => on(f.get(c)), (v) => { if (v) rules.run(r, w); })); }
      else if (r.when === 'change' && r.is) { const f = formula(r.is); openings.push(() => st.of(w, f, (_, f0) => { if (!f0) rules.run(r, w); })); }
    }
  };

  /** a box's own way of laying out what is in it */
  const lay = (e: HTMLElement, p: Part): void => {
    const way = p.way ?? 'down', c = e.style;
    if (way === 'across') e.classList.add('gs-across');
    c.gap = `${p.gap ?? 8}px`; if (p.pad) c.padding = `${p.pad}px`;
    if (way === 'wrap') { e.classList.add('gs-across'); c.flexWrap = 'wrap'; }
    if (way === 'grid') { c.display = 'grid'; c.gridTemplateColumns = p.colMin ? `repeat(auto-fill, minmax(min(100%, ${p.colMin}px), 1fr))` : `repeat(${Math.max(1, p.cols ?? 2)}, minmax(0, 1fr))`; c.justifyItems = p.sit && p.sit !== 'spread' ? SIT[p.sit] : 'stretch'; c.alignItems = p.level && p.level !== 'spread' ? LEVEL[p.level] : 'stretch'; }
    else if (way === 'stack') { e.classList.add('gs-stack'); c.justifyItems = p.sit && p.sit !== 'spread' ? SIT[p.sit] : 'stretch'; c.alignItems = p.level && p.level !== 'spread' ? LEVEL[p.level] : 'stretch'; }
    else if (p.level) { if (way === 'down') c.justifyContent = LEVEL[p.level]; else c.alignItems = LEVEL[p.level]; if (way === 'wrap') c.alignContent = LEVEL[p.level]; }
  };
  const size = (e: HTMLElement, v: Size | undefined, side: 'width' | 'height', p: Part, x: In): void => {
    const wide = side === 'width';
    if (typeof v === 'number') { if (v) e.style[!wide && (p.kind === 'saves' || p.kind === 'page' || p.kind === 'keys') ? 'maxHeight' : side] = `${v}px`; }
    else if (v === 'fit') { e.style[side] = 'fit-content'; if (wide && (x.way ?? 'down') === 'down' && (x.sit ?? 'start') === 'start') e.style.alignSelf = 'flex-start'; }
    else if (v?.startsWith('fill')) {
      const k = Number(v.slice(5)) || 1, along = wide ? x.way === 'across' || x.way === 'wrap' : x.way === 'down' || x.way === undefined;
      if (x.way === 'root' || x.way === 'grid' || x.way === 'stack') { e.style[side] = '100%'; }
      else if (along) { e.style.flex = `${k} 1 0px`; e.style[wide ? 'minWidth' : 'minHeight'] = '0'; } else e.style.alignSelf = 'stretch';
    }
  };
  const pin = (e: HTMLElement, p: Part, top: boolean): void => {
    const q = p.pin!, [css, over] = PIN[q.at] ?? PIN['top left'], away = q.away !== undefined ? `${q.away}px` : top ? 'var(--gs-away)' : '0px', x = q.x ?? 0, y = q.y ?? 0;
    e.classList.add('gs-pin');
    for (const d of css.split(';')) { const [k, v] = d.split(':'), from = k === 'right' || k === 'bottom' ? -1 : 1, by = (k === 'left' || k === 'right' ? x : y) * from; e.style.setProperty(k, `calc(${v.length === 1 ? away : v} + ${by}px)`); }
    e.style.translate = over;
    const wide = (STRETCHES as readonly string[]).includes(q.at);
    if (!wide || q.at.startsWith('down')) e.style.maxWidth = `calc(100% - 2 * ${away})`; if (!wide || q.at.startsWith('across')) e.style.maxHeight = `calc(100% - 2 * ${away})`;
  };

  /** a text and the values in it */
  const text = (host: HTMLElement, p: Part, w: Place, changed?: () => void): void => {
    const src = p.text ?? '';
    if (!src.includes('{')) { host.textContent = src; return; }
    if (src.includes('{key:')) { const f = (c: Scope): string => fill(textOf(keyText(src)), c), x = st.watch(w, textOf(src).names, f, (v) => { host.textContent = v; }); st.look(x.run); return; }
    const q = textOf(src);
    if (p.count && !quiet && !calm()) {
      // (each number on its way from what it was; what is not a number is simply there)
      const was: number[] = q.bits.map(() => 0), now = [...was]; let goal: (Val | null)[] = [], k = 1;
      const write = (): void => { host.textContent = q.bits.map((b, i) => (typeof b === 'string' ? b : typeof goal[i] === 'number' ? put(b, k >= 1 ? goal[i] as number : Number.isInteger(goal[i]) ? Math.round(now[i]) : now[i]) : put(b, goal[i] as Val))).join(''); };
      const step = (dt: number): boolean => { k = Math.min(1, k + dt / p.count!); const e = 1 - (1 - k) ** 3; goal.forEach((g, i) => { if (typeof g === 'number') now[i] = was[i] + (g - was[i]) * e; }); write(); if (k >= 1) changed?.(); return k < 1; };
      moving.push(step);
      st.watch(w, q.names, (c) => { const g = q.bits.map((b) => (typeof b === 'string' ? null : b.f.get(c))); return g.every((v, i) => v === goal[i]) && goal.length ? goal : g; }, (g) => { goal = g; now.forEach((v, i) => { was[i] = v; }); k = 0; write(); frames(step); });
      return;
    }
    st.watch(w, q.names, (c) => fill(q, c), (v, f0) => { host.textContent = v; if (!f0) changed?.(); });
  };
  /** how much of its range a bar or a ring shows, on its way there where it has an `ease` */
  const share = (p: Part, w: Place, to: (k: number) => void, changed?: () => void): void => {
    const f = formula(p.bind ?? ''), a = p.min ?? 0, b = p.max ?? 1; let now = 0, goal = 0;
    const step = (dt: number): boolean => { const d = goal - now; if (Math.abs(d) < 0.0005) { now = goal; to(now); return false; } now += d * (1 - Math.exp((-dt * 4) / p.ease!)); to(now); return true; };
    if (p.ease) moving.push(step);
    // (a bar without an ease slides there by the browser, a two-hundredth at a time)
    const fine = p.kind === 'ring' ? 2000 : 200;
    st.watch(w, f.names, (c) => Math.round(Math.max(0, Math.min(1, (num(f.get(c)) - a) / (b - a || 1))) * fine) / fine, (v, f0) => { goal = v; if (f0 || !p.ease || calm() || quiet) { now = v; to(v); } else frames(step); if (!f0) changed?.(); });
  };
  /** a slider, a switch, a choice or a text box over one of the panel's own values (or a setting, by its new name) */
  const dial = (p: Part, w: Place): (Dial & { names: string[] }) | null => {
    const b = p.bind?.startsWith('in.') ? behind(p.bind, w.scope) : p.bind ?? '', old = dialOf(b.startsWith('setting.') ? `set:${b.slice(8)}` : b); if (old) return { ...old, options: p.values ?? old.options, names: [b.startsWith('value:') ? `game.${b.slice(6)}` : `setting.${b.replace(/^(set:|setting\.)/, '')}`] };
    const k = b.replace(/^panel\./, ''); if (!b.startsWith('panel.') || !st.own.has(k)) return null;
    return { label: p.text ?? k, min: p.min ?? 0, max: p.max ?? 1, step: p.step ?? (p.max && p.max > 1 ? 1 : 0.05), unit: '', options: p.values, names: [b], get: () => { const v = st.own.get(k); return p.values && typeof v === 'string' ? Math.max(0, p.values.indexOf(v)) : num(v); }, set: (v) => { const was = st.own.get(k); st.set(k, p.values && typeof was === 'string' ? p.values[v] ?? '' : typeof was === 'boolean' ? v > 0.5 : v); } };
  };
  const ring = (p: Part, w: Place, e: HTMLElement, changed: () => void): void => {
    const from = p.from ?? 0, to_ = p.to ?? 360, span = Math.max(1, Math.min(360, to_ - from)), thick = p.thick ?? 8, d = typeof p.w === 'number' ? p.w : 96, r = 50 - (thick / d) * 50, long = 2 * Math.PI * r, part_ = (span / 360) * long;
    const g = svg('svg', { viewBox: '0 0 100 100', 'aria-hidden': 'true' }), arc = (cls: string): SVGElement => svg('circle', { class: cls, cx: 50, cy: 50, r, 'stroke-width': (thick / d) * 100, 'stroke-dasharray': `${part_} ${long}`, transform: `rotate(${from - 90} 50 50)` });
    g.append(arc('gs-track'));
    for (let i = 0; i < (p.ticks ?? 0); i++) { const a = from + (span * i) / Math.max(1, span >= 360 ? p.ticks! : p.ticks! - 1); g.append(svg('line', { class: 'gs-tick', x1: 50, x2: 50, y1: 50 - r + (thick / d) * 62, y2: 50 - r + (thick / d) * 62 + 5, transform: `rotate(${a} 50 50)` })); }
    if (p.hand === 'needle') { const h = svg('g', { class: 'gs-needle' }); h.append(svg('path', { d: `M48.6 54 L49.4 ${54 - r} L50.6 ${54 - r} L51.4 54 Z` }), svg('circle', { cx: 50, cy: 50, r: 3.4 })); g.append(h); share(p, w, (k) => { h.style.transform = `rotate(${from + span * k}deg)`; }, changed); }
    else { const a = arc('gs-arc'); g.append(a); share(p, w, (k) => { a.style.strokeDashoffset = String(part_ * (1 - k)); a.style.visibility = k > 0 ? '' : 'hidden'; }, changed); }
    e.append(g);
  };

  const inside = (ps: readonly Part[] | undefined, id: string, x: In, host: HTMLElement): void => { ps?.forEach((c, i) => { const e = part(c, `${id}${i}`, x); host.append(e); if (c.pin) host.style.position = 'relative'; }); };
  const part = (p0: Part, id: string, x: In, top = false): HTMLElement => {
    let e: HTMLElement, p = env.narrow && p0.narrow ? { ...p0, ...p0.narrow } : p0, w = x.w;
    // ---- a piece: its own parts, with what this copy gives it and what is different in it
    if (p.kind === 'piece') {
      const f = pieceOf(p.piece);
      if (!f || x.deep.includes(f.piece) || x.deep.length > 7) { e = mk('div', 'gs-none'); e.textContent = f ? `"${f.piece}" holds itself` : `There is no piece "${p.piece ?? ''}"`; at.set(id, e); e.dataset.part = id; return e; }
      const given = Object.fromEntries((f.settings ?? []).map((g) => [g.name, givenOf(p.set?.[g.name] ?? g.value)]));
      const inner: In = { w: new Place({ ...w.scope, item: undefined, given, outer: w.scope }, w), way: 'down', pre: p.name ? `${x.pre}${p.name}.` : x.pre, deep: [...x.deep, f.piece] };
      const over = (q: Part, k: string): Part => { const b = p.but?.[k], c = b ? { ...q, ...b, look: b.look || q.look ? { ...q.look, ...b.look } : undefined } : q; return c.parts && p.but ? { ...c, parts: c.parts.map((y, i) => over(y, `${k}.${i}`)) } : c; };
      const ps = f.parts.map((q, i) => over(q, String(i)));
      // (one part of it is the copy itself: no box round a box)
      if (ps.length === 1) e = part(ps[0], `${id}#0`, { ...inner, way: x.way });
      else { e = mk('div', 'gs-box'); inside(ps, `${id}#`, inner, e); }
      p = { ...p, text: undefined };
    } else {
      // (what is not there has nothing to work out)
      if (p.parts && (p.when || p.hidden)) w = new Place(w.scope, w);
      const moved = (): void => { if (p.move?.change && opened) play(e, p.move.change, 'change', t); };
      const y: In = { ...x, w, way: p.way ?? 'down', sit: p.sit };
      switch (p.kind) {
        case 'box': case 'scroll': {
          e = mk('div', `gs-box ${p.kind === 'scroll' ? 'gs-scroll' : ''} gs-sit-${p.sit ?? 'start'} gs-fill-${p.fill ?? 'none'}`); lay(e, p); inside(p.parts, `${id}.`, y, e);
          if (p.kind === 'scroll' && !acts(p.parts)) { e.tabIndex = 0; e.classList.add('gs-reads'); e.setAttribute('role', 'group'); e.setAttribute('aria-label', p.text ?? 'Text'); }
          break;
        }
        case 'button': {
          const b = e = mk('button', 'gs-button') as HTMLButtonElement; b.type = 'button';
          if (p.parts?.length) { b.classList.add('gs-holds', `gs-sit-${p.sit ?? 'start'}`); lay(b, p); if (p.text) { const n = mk('span', ''); text(n, p, w, moved); b.append(n); } inside(p.parts, `${id}.`, y, b); } else text(b, p, w, moved);
          b.addEventListener('click', () => { if (b.classList.contains('gs-no')) return; run(p.logic, 'press', w); env.press(p.name ? x.pre + p.name : '', p.action ?? '', w.scope.item?.id as string | undefined); });
          break;
        }
        case 'bar': {
          e = mk('div', 'gs-bar');
          if (p.segs && p.segs > 1) { e.classList.add('gs-segs'); const list = Array.from({ length: Math.min(60, p.segs) }, () => { const i = mk('i', ''); i.append(mk('b', '')); e.append(i); return i.firstChild as HTMLElement; }); share(p, w, (k) => list.forEach((b, i) => { b.style.transform = `scaleX(${Math.max(0, Math.min(1, k * list.length - i))})`; }), moved); }
          else { const f = mk('i', ''); e.append(f); if (p.ease) f.style.transition = 'none'; share(p, w, (k) => { f.style.transform = `scaleX(${k})`; }, moved); }
          break;
        }
        case 'ring': {
          e = mk('div', 'gs-ring'); ring(p, w, e, moved);
          if (p.parts?.length) { const c = mk('div', 'gs-box gs-mid'); inside(p.parts, `${id}.`, { ...y, way: 'down' }, c); e.append(c); }
          break;
        }
        case 'slider': case 'switch': case 'choice': {
          const d = dial(p, w);
          e = mk('label', 'gs-row');
          const name = mk('span', 'gs-name'); if (p.text?.includes('{')) text(name, p, w); else name.textContent = p.text || d?.label || p.bind || 'Nothing to set yet'; e.append(name);
          if (!d) { e.classList.add('gs-off'); break; }
          const set = (v: number): void => { d.set(v); run(p.logic, 'change', w); }, watch = (put_: (v: number) => void): void => { st.watch(w, d.names, d.get, put_); };
          if (p.kind === 'choice') {
            const c = mk('select', 'gs-choice') as HTMLSelectElement;
            (d.options ?? []).forEach((o, i) => c.append(new Option(o, String(i))));
            c.addEventListener('change', () => set(Number(c.value)));
            watch((v) => { c.value = String(v); }); e.append(c);
          } else {
            const i = mk('input', p.kind === 'switch' ? 'gs-switch' : 'gs-slider') as HTMLInputElement;
            if (p.kind === 'switch') { i.type = 'checkbox'; i.setAttribute('role', 'switch'); i.addEventListener('change', () => set(+i.checked)); watch((v) => { i.checked = v > 0.5; }); e.append(i); }
            else {
              i.type = 'range'; i.min = String(d.min); i.max = String(d.max); i.step = String(d.step);
              const n = mk('output', 'gs-num');
              i.addEventListener('input', () => { set(Number(i.value)); });
              watch((v) => { i.value = String(v); i.style.setProperty('--k', String((v - d.min) / (d.max - d.min || 1))); n.textContent = d.min === 0 && d.max === 1 ? `${Math.round(v * 100)}%` : `${Number(v.toFixed(2))}${d.unit ? ` ${d.unit}` : ''}`; });
              e.append(i, n);
            }
          }
          break;
        }
        case 'input': {
          const k = (p.bind?.startsWith('in.') ? behind(p.bind, w.scope) : p.bind ?? '').replace(/^panel\./, ''), i = e = mk('input', 'gs-input') as HTMLInputElement;
          i.type = 'text'; i.placeholder = p.hint ?? ''; i.setAttribute('aria-label', p.text ?? p.hint ?? p.name ?? 'Text'); i.autocomplete = 'off'; i.spellcheck = false; if (p.most) i.maxLength = p.most; if (p.number) i.inputMode = 'decimal';
          i.addEventListener('input', () => { if (p.number) { const c = i.value.replace(/[^\d.-]/g, ''); if (c !== i.value) i.value = c; } st.set(k, p.number ? num(i.value) : i.value); run(p.logic, 'change', w); });
          i.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && !ev.isComposing) run(p.logic, 'press', w); });
          st.watch(w, [`panel.${k}`], (c) => c.read(`panel.${k}`), (v) => { if (document.activeElement !== i || (p.number ? num(i.value) !== num(v) : i.value !== v)) i.value = v === undefined || (p.number && v === 0) ? '' : String(v); });
          break;
        }
        case 'tabs': {
          const k = (p.bind ?? 'panel.tab').replace(/^panel\./, ''), bar = mk('div', 'gs-tabbar'), kids = p.parts ?? [], look = lookOf(t, p.each, p.eachLook), cls = look ? looks.of(look, true) : '';
          e = mk('div', 'gs-box gs-tabs gs-sit-start'); e.style.gap = `${p.gap ?? 10}px`; if (p.pad) e.style.padding = `${p.pad}px`; bar.setAttribute('role', 'tablist'); e.append(bar);
          // (each is made the first time it is looked at, and rests while another is)
          const made: (HTMLElement | null)[] = kids.map(() => null), places = kids.map(() => new Place(w.scope, w)), btns = kids.map((c, i) => {
            const b = mk('button', `gs-tab ${cls}`) as HTMLButtonElement; b.type = 'button'; b.setAttribute('role', 'tab'); b.dataset.part = `${id}.${i}`; text(b, { kind: 'text', text: c.text ?? c.name ?? String(i + 1) }, w);
            b.addEventListener('click', () => { const v = c.name ?? String(i); if (st.own.get(k) === v) return; st.set(k, v); run(p.logic, 'change', w); }); bar.append(b); return b;
          });
          st.watch(w, [`panel.${k}`], (c) => Math.max(0, kids.findIndex((q, i) => (q.name ?? String(i)) === c.read(`panel.${k}`))), (n) => kids.forEach((c, i) => {
            const on_ = i === n; btns[i].classList.toggle('gs-chosen', on_); btns[i].setAttribute('aria-selected', String(on_));
            if (on_ && !made[i]) { const m = made[i] = part({ ...c, text: undefined }, `${id}.${i}`, { ...y, w: places[i], way: 'down' }); m.setAttribute('role', 'tabpanel'); m.classList.add('gs-tabbed'); e.append(m); }
            if (made[i]) { made[i]!.hidden = !on_; if (on_) { st.awake(places[i]); if (opened) play(made[i]!, c.move?.in, 'in', t); } else places[i].asleep = true; }
          }));
          break;
        }
        case 'list': {
          const look = lookOf(t, p.each, p.eachLook), whole = !acts(p.parts), press = whole && !!(p.pick || p.logic?.some((r) => r.when === 'press')), cls = look ? looks.of(look, press) : '';
          const l: List = new List(p, w, st, {
            slot: (place, one) => {
              const r = mk(press ? 'button' : 'div', `gs-row-of ${press ? 'gs-button' : ''} gs-box gs-sit-${p.sit ?? 'start'} ${cls}`); if (press) (r as HTMLButtonElement).type = 'button'; r.dataset.part = id;
              look?.if?.forEach((c, i) => { const f = formula(c.when); st.watch(place, f.names, (v) => on(f.get(v)), (v) => r.classList.toggle(`c${i}`, v)); });
              p.parts?.forEach((c, i) => { const k = `${id}.${i}`, had = at.get(k), m = part(c, k, { ...x, w: place, way: 'down' }); if (had && !one) at.set(k, had); r.append(m); });
              if (p.off) { const f = formula(p.off); st.watch(place, f.names, (c) => on(f.get(c)), (v) => { r.classList.toggle('gs-no', v); r.setAttribute('aria-disabled', String(v)); }); }
              r.addEventListener('click', (ev) => { if (r.classList.contains('gs-no') || (!press && (ev.target as Element).closest('button, input, select') !== null)) return; run(p.logic, 'press', place); if (p.name && press) env.press(x.pre + p.name, '', place.scope.item?.id as string | undefined); });
              return r;
            },
            empty: (place) => { const b = mk('div', 'gs-box gs-empty'); p.empty?.forEach((c, i) => b.append(part(c, `${id}.e${i}`, { ...x, w: place, way: 'down' }))); return b; },
            picked: (place) => run(p.logic, 'change', place),
          });
          e = l.el; if (p.h === undefined && !p.hMax) e.classList.add('gs-whole');
          const a = e.firstElementChild as HTMLElement; a.style.gap = `${p.gap ?? 4}px`; if (p.pad) e.style.padding = `${p.pad}px`;
          if (p.way === 'across') a.classList.add('gs-across'); else if (p.cols || p.colMin) { a.style.display = 'grid'; a.style.gridTemplateColumns = p.colMin ? `repeat(auto-fill, minmax(min(100%, ${p.colMin}px), 1fr))` : `repeat(${p.cols}, minmax(0, 1fr))`; }
          break;
        }
        case 'image': {
          if (p.path) { const g = svg('svg', { viewBox: '0 0 24 24', 'aria-hidden': p.text ? 'false' : 'true' }); const d = svg('path', {}); if (p.path.includes('{')) { const q = textOf(p.path); st.watch(w, q.names, (c) => fill(q, c), (v) => d.setAttribute('d', v)); } else d.setAttribute('d', p.path); g.append(d); e = mk('span', 'gs-icon'); if (p.text) { e.setAttribute('role', 'img'); e.setAttribute('aria-label', p.text); } e.append(g); if (p.tint) { const c = colour(p.tint, t); if (c) e.style.color = c; } break; }
          const src = p.src ?? '', q = textOf(src), fill_ = (v: string): void => {
            if (p.tint) { const m = `url("${encodeURI(fileAt(v)).replace(/"/g, '%22')}")`; e.style.setProperty('mask-image', m); e.style.setProperty('-webkit-mask-image', m); } else { (e as HTMLImageElement).hidden = !v; if (v) (e as HTMLImageElement).src = fileAt(v); }
          };
          e = mk(p.tint ? 'span' : 'img', p.tint ? 'gs-image gs-tint' : 'gs-image');
          if (p.tint) { e.style.backgroundColor = colour(p.tint, t) ?? 'currentColor'; if (p.text) { e.setAttribute('role', 'img'); e.setAttribute('aria-label', p.text); } } else (e as HTMLImageElement).alt = p.text ?? '';
          if (p.fit) { const f = p.fit === 'stretch' ? 'fill' : p.fit; e.style.objectFit = f; if (p.tint) e.style.setProperty('mask-size', p.fit === 'stretch' ? '100% 100%' : p.fit); }
          if (src.includes('{')) st.watch(w, q.names, (c) => fill(q, c), fill_); else if (src || !p.tint) { if (p.tint) fill_(src); else (e as HTMLImageElement).src = fileAt(src); }
          break;
        }
        case 'page': {
          // (a long text kept as a page of its own, as the credits are: fetched when the panel opens. Nothing in it runs; its links open beside the game)
          const box = e = mk('div', 'gs-page'); box.tabIndex = 0; box.setAttribute('role', 'document'); box.setAttribute('aria-label', p.text ?? 'Text');
          const none = (): void => { const n = mk('p', 'gs-none'); n.textContent = 'This text could not be read.'; box.replaceChildren(n); };
          void fetch(`${import.meta.env.BASE_URL}${(p.src ?? '').replace(/^\//, '')}`).then(async (r) => {
            const main = r.ok ? new DOMParser().parseFromString(await r.text(), 'text/html').querySelector('main') : null; if (!main) return none();
            for (const x of main.querySelectorAll('script, style, iframe, h1')) x.remove();
            for (const a of main.querySelectorAll('a')) { a.target = '_blank'; a.rel = 'noreferrer'; }
            box.replaceChildren(...main.childNodes);
          }).catch(none);
          break;
        }
        case 'keys': { const k = keyList(); e = k.el; st.look(k.refresh); break; }
        case 'line': e = mk('hr', 'gs-line'); break;
        case 'space': e = mk('div', ''); break;
        case 'saves': {
          const box = e = mk('div', 'gs-saves'), act = p.action?.startsWith('save') ? 'save' : 'load';
          st.watch(w, ['~saves.'], () => env.saves().map((x) => x.slot + x.at).join(), () => {
            const list = env.saves();
            box.replaceChildren(...(act === 'save' ? [(() => {
              const b = mk('button', 'gs-save gs-new'); (b as HTMLButtonElement).type = 'button'; b.textContent = 'New save';
              b.addEventListener('click', () => { let n = 1; while (env.saves().some((x) => x.slot === `Save ${n}`)) n++; env.press(p.name ?? 'save', `save:Save ${n}`); });
              return b;
            })()] : []), ...list.filter((x) => act === 'load' || x.slot !== 'auto').map((x) => {
              const row = mk('div', 'gs-saverow'), b = mk('button', 'gs-save'), n = mk('b', ''), w = mk('span', '');
              (b as HTMLButtonElement).type = 'button';
              n.textContent = slotName(x.slot); w.textContent = `${x.place} · ${new Date(x.at).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`;
              b.append(n, w); b.addEventListener('click', () => env.press(p.name ?? act, `${act}:${x.slot}`)); row.append(b);
              if (env.drop) {
                // (pressed twice: a save thrown away does not come back)
                const d = mk('button', 'gs-drop'); (d as HTMLButtonElement).type = 'button'; d.textContent = 'Delete'; let sure = 0;
                d.addEventListener('click', () => { if (sure) env.drop!(x.slot); else { d.textContent = 'Sure?'; sure = window.setTimeout(() => { sure = 0; d.textContent = 'Delete'; }, 3000); } });
                row.append(d);
              }
              return row;
            }));
            if (!box.childElementCount) { const n = mk('p', 'gs-none'); n.textContent = 'No saved games yet'; box.append(n); }
          });
          break;
        }
        default: e = mk('div', `gs-text gs-${p.size ?? 'text'} ${p.bold ? 'gs-bold' : ''} ${p.quiet ? 'gs-quiet' : ''} ${p.one ? 'gs-one' : ''}`); text(e, p, w, moved);
      }
      const look = lookOf(t, p.style, p.look);
      if (look) { const press = p.kind === 'button' || !!p.logic?.some((r) => r.when === 'press'); e.classList.add(looks.of(look, press)); look.if?.forEach((c, i) => { const f = formula(c.when); st.watch(x.w, f.names, (v) => on(f.get(v)), (v) => e.classList.toggle(`c${i}`, v)); }); }
      if (p.kind !== 'list') {
        if (p.off) { const f = formula(p.off), i = e.matches('label') ? e.querySelector<HTMLInputElement>('input, select') : p.kind === 'input' ? (e as HTMLInputElement) : null; st.watch(x.w, f.names, (c) => on(f.get(c)), (v) => { e.classList.toggle('gs-no', v); if (i) i.disabled = v; else e.setAttribute('aria-disabled', String(v)); }); }
        if (!quiet && p.logic && p.kind !== 'button' && p.kind !== 'input' && p.logic.some((r) => r.when === 'press')) {
          e.tabIndex = 0; e.setAttribute('role', 'button'); e.classList.add('gs-press');
          e.addEventListener('click', () => { if (!e.classList.contains('gs-no')) run(p.logic, 'press', w); }); e.addEventListener('keydown', (ev) => { if (ev.target === e && (ev.key === 'Enter' || ev.key === ' ')) { ev.preventDefault(); e.click(); } });
        }
        if (p.on) { const f = formula(p.on); st.watch(x.w, f.names, (c) => on(f.get(c)), (v) => { e.classList.toggle('gs-chosen', v); if (p.kind === 'button') e.setAttribute('aria-pressed', String(v)); }); }
      }
    }
    if (p.logic && !quiet) { const at_ = w; if (p.logic.some((r) => r.when === 'hover' || r.when === 'leave')) { e.classList.add('gs-press'); e.addEventListener('pointerenter', () => run(p.logic, 'hover', at_)); e.addEventListener('pointerleave', () => run(p.logic, 'leave', at_)); e.addEventListener('focus', () => { if (!e.matches(':hover')) run(p.logic, 'hover', at_); }); e.addEventListener('blur', () => { if (!e.matches(':hover')) run(p.logic, 'leave', at_); }); } arm(p.logic, at_); }
    // ---- how big, and where
    size(e, p.w, 'width', p, x); size(e, p.h, 'height', p, x);
    const c = e.style; if (p.wMin) c.minWidth = `${p.wMin}px`; if (p.wMax) c.maxWidth = `min(100%, ${p.wMax}px)`; if (p.hMin) c.minHeight = `${p.hMin}px`; if (p.hMax) c.maxHeight = `${p.hMax}px`;
    if (p.pin) pin(e, p, top);
    // ---- there or not
    if (p.when || p.hidden || (p.name && hides.has(p.name))) {
      const f = p.when ? formula(p.when) : null, own = p.name && hides.has(p.name) ? `~${p.name}` : '', inner = w !== x.w ? w : null; let going: Animation | null = null;
      if (own && !st.own.has(own)) st.own.set(own, !p.hidden);
      st.watch(x.w, [...(f?.names ?? []), ...(own ? [`panel.${own}`] : [])], (v) => (!f || on(f.get(v))) && (own ? !!st.own.get(own) : !p.hidden), (v, f0) => {
        going?.cancel(); going = null;
        if (inner) { if (v) st.awake(inner); else inner.asleep = true; }
        if (v) { e.hidden = false; if (!f0 && opened) play(e, p.move?.in, 'in', t); return; }
        going = f0 || !opened ? null : play(e, p.move?.out, 'out', t); if (!going) { e.hidden = true; return; }
        const a = going; a.onfinish = () => { if (a === going) { e.hidden = true; a.cancel(); going = null; } };
      });
    }
    if (p.move?.in && !quiet) openings.push(() => play(e, p.move!.in, 'in', t));
    if (p.name) { byName.set(p.name, e); e.dataset.name = x.pre + p.name; }
    if (p.start) first ??= e;
    at.set(id, e); e.dataset.part = id;
    return e;
  };
  /** the parts a rule shows or hides, by name: those alone can be */
  const hides = new Set<string>();
  const steps = (l: readonly import('../game/kit/screens').Step[] | undefined): void => { for (const k of l ?? []) { if ((k.do === 'show' || k.do === 'hide') && k.name) hides.add(k.name); steps(k.then); steps(k.else); } };
  const scan = (ps: readonly Part[] | undefined, deep = 0): void => { for (const p of ps ?? []) { for (const r of p.logic ?? []) steps(r.do); scan(p.parts, deep); scan(p.empty, deep); if (p.kind === 'piece' && deep < 8) scan(pieceOf(p.piece)?.parts, deep + 1); } };
  for (const r of s.logic ?? []) steps(r.do); scan(s.parts);

  // (those pinned each at their own place; the rest in the panel's one column. Later ones lie over earlier ones)
  let body: HTMLElement | null = null;
  s.parts.forEach((p, i) => {
    const e = part(p, String(i), { w: st.root, way: p.pin ? 'root' : 'down', pre: '', deep: [] }, true);
    if (p.pin) { root.append(e); return; }
    if (!body) root.append(body = mk('div', 'gs-panel')); body.append(e);
  });
  if (!body && !s.parts.length) root.append(mk('div', 'gs-panel'));
  if (looks.el.textContent) root.prepend(looks.el);
  arm(s.logic, st.root);
  if (s.move?.in) { root.style.animation = 'none'; if (!quiet) openings.push(() => play(root, s.move!.in, 'in', t)); }
  // (once it is on the page: what is measured and what moves needs it there)
  const open = (): void => { if (opened || done) return; opened = true; for (const f of openings) f(); };
  let done = false; queueMicrotask(open);
  const end = (): void => { done = true; st.end(); rules.end(); for (const f of moving) unframed(f); root.remove(); };
  return {
    drop: end, el: root, at, store: st, get start() { return first; },
    wake: (n) => st.wake(n), poll: () => { st.poll(); }, get asks() { return st.asks; },
    refresh: () => { st.poll(); st.flush(); },
    leave: () => {
      if (done) return;
      for (const f of endings) f();
      const a = quiet ? null : play(root, s.move?.out, 'out', t); if (!a) { end(); return; }
      // (it is a picture on its way out: nothing of it is pressed any more)
      done = true; st.end(); rules.end(); root.inert = true; root.style.pointerEvents = 'none'; a.onfinish = a.oncancel = end;
    },
  };
}
