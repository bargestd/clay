// Draws the game's panels and menus (src/game/kit/screens.ts says what they are) as plain page elements over the view.
// The same code draws a panel in the game and in the editor's Panels window, given what it needs to know by `Env`.
//
// Cost: a panel's elements are made when it is first shown; what changes on it is written ten times a second, and only
// what is different. Nothing with none showing.
import './screens.css';
import type { Part, ScreenFile, Theme } from '../game/kit/screens';
import { getParam, setParam } from '../game/params';
import { PARAM_BY_KEY } from '../game/graph/params';
import { setSetting, setting, settingOf } from '../game/kit/settings';
import { keyText } from '../game/kit/keys';
import { keyList } from './keys';
import { slotName, type SaveFile } from '../game/kit/saves';
import { heard } from '../sound/menu';

export interface Env {
  /** only a picture of the panel: it makes no sound */
  quiet?: boolean;
  value(name: string): string | number | undefined;
  press(name: string, action: string): void;
  saves(): SaveFile[];
  drop?(slot: string): void;
}
export interface Drawn { el: HTMLElement; refresh(): void; /** the part's own element by where it is in the file */ at: Map<string, HTMLElement> }

const mk = (tag: string, cls: string): HTMLElement => { const e = document.createElement(tag); e.className = cls; return e; };
const say = (v: string | number | undefined): string => (v === undefined ? '' : typeof v === 'number' ? (Number.isInteger(v) ? v.toLocaleString() : v.toFixed(Math.abs(v) < 10 ? 1 : 0)) : v);
const on = (v: string | number | undefined): boolean => v !== undefined && v !== 0 && v !== '' && v !== 'no' && v !== 'false';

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

export function drawScreen(s: ScreenFile, t: Theme, env: Env): Drawn {
  const el = mk('div', `gs-root ${s.hold ? 'gs-hold' : ''}`), body = mk('div', 'gs-panel'), at = new Map<string, HTMLElement>(), live: (() => void)[] = [];
  el.dataset.at = s.at; el.dataset.screen = s.screen;
  el.style.setProperty('--gs-away', `${s.away ?? 24}px`);
  el.style.setProperty('--gs-dim', String(s.dim ?? 0));
  dress(el, t, env.quiet);
  if (s.hold) { el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', s.title ?? s.screen); }
  el.append(body);
  /** written only when it is different */
  const watch = <T,>(get: () => T, put: (v: T) => void): void => { let was: T | undefined, first = true; const f = () => { const v = get(); if (first || v !== was) { first = false; was = v; put(v); } }; live.push(f); f(); };
  const part = (p: Part, id: string): HTMLElement => {
    let e: HTMLElement;
    const text = (host: HTMLElement): void => {
      const src = p.text ?? '';
      if (src.includes('{')) watch(() => keyText(src).replace(/\{([\w.]+)\}/g, (_, n: string) => say(env.value(n))), (v) => { host.textContent = v; }); else host.textContent = src;
    };
    switch (p.kind) {
      case 'box': {
        e = mk('div', `gs-box ${p.way === 'across' ? 'gs-across' : ''} gs-sit-${p.sit ?? 'start'} gs-fill-${p.fill ?? 'none'}`);
        e.style.gap = `${p.gap ?? 8}px`; if (p.pad) e.style.padding = `${p.pad}px`;
        (p.parts ?? []).forEach((c, i) => e.append(part(c, `${id}.${i}`)));
        break;
      }
      case 'button': {
        const b = e = mk('button', 'gs-button'); (b as HTMLButtonElement).type = 'button'; text(b);
        b.addEventListener('click', () => env.press(p.name ?? '', p.action ?? ''));
        break;
      }
      case 'bar': {
        e = mk('div', 'gs-bar'); const f = mk('i', ''); e.append(f);
        watch(() => { const v = env.value(p.bind ?? ''); return typeof v === 'number' ? Math.round(Math.max(0, Math.min(1, v)) * 200) / 200 : 0; }, (v) => { f.style.transform = `scaleX(${v})`; });
        break;
      }
      case 'slider': case 'switch': case 'choice': {
        const d = dialOf(p.bind);
        e = mk('label', 'gs-row');
        const name = mk('span', 'gs-name'); name.textContent = p.text || d?.label || p.bind || 'Nothing to set yet'; e.append(name);
        if (!d) { e.classList.add('gs-off'); break; }
        if (p.kind === 'choice') {
          const c = mk('select', 'gs-choice') as HTMLSelectElement;
          (d.options ?? []).forEach((o, i) => c.append(new Option(o, String(i))));
          c.addEventListener('change', () => d.set(Number(c.value)));
          watch(d.get, (v) => { c.value = String(v); }); e.append(c);
        } else {
          const i = mk('input', p.kind === 'switch' ? 'gs-switch' : 'gs-slider') as HTMLInputElement;
          if (p.kind === 'switch') { i.type = 'checkbox'; i.setAttribute('role', 'switch'); i.addEventListener('change', () => d.set(+i.checked)); watch(d.get, (v) => { i.checked = v > 0.5; }); e.append(i); }
          else {
            i.type = 'range'; i.min = String(d.min); i.max = String(d.max); i.step = String(d.step);
            const n = mk('output', 'gs-num');
            i.addEventListener('input', () => { d.set(Number(i.value)); });
            watch(d.get, (v) => { i.value = String(v); i.style.setProperty('--k', String((v - d.min) / (d.max - d.min || 1))); n.textContent = d.min === 0 && d.max === 1 ? `${Math.round(v * 100)}%` : `${Number(v.toFixed(2))}${d.unit ? ` ${d.unit}` : ''}`; });
            e.append(i, n);
          }
        }
        break;
      }
      case 'image': { const i = e = mk('img', 'gs-image'); (i as HTMLImageElement).src = `${import.meta.env.BASE_URL}${(p.src ?? '').replace(/^\//, '')}`; (i as HTMLImageElement).alt = p.text ?? ''; break; }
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
      case 'keys': { const k = keyList(); e = k.el; live.push(k.refresh); break; }
      case 'line': e = mk('hr', 'gs-line'); break;
      case 'space': e = mk('div', ''); break;
      case 'saves': {
        const box = e = mk('div', 'gs-saves'), act = p.action?.startsWith('save') ? 'save' : 'load';
        watch(() => env.saves().map((x) => x.slot + x.at).join(), () => {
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
      default: e = mk('div', `gs-text gs-${p.size ?? 'text'} ${p.bold ? 'gs-bold' : ''} ${p.quiet ? 'gs-quiet' : ''}`); text(e);
    }
    if (p.w) e.style.width = `${p.w}px`;
    if (p.h) e.style[p.kind === 'saves' || p.kind === 'page' || p.kind === 'keys' ? 'maxHeight' : 'height'] = `${p.h}px`;
    if (p.when) watch(() => on(env.value(p.when!)), (v) => { e.hidden = !v; });
    at.set(id, e); e.dataset.part = id;
    return e;
  };
  s.parts.forEach((p, i) => body.append(part(p, String(i))));
  return { el, at, refresh: () => { for (const f of live) f(); } };
}
