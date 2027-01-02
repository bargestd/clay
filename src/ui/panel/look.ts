// A part's own look (src/game/kit/screens.ts Style) as CSS: its named style, then what is the part's alone, and for each state only what is different
// there. One class for each look there is on a panel, however many parts have it; the browser does the states. Order: as it is, while something is so,
// pointed at, chosen, focused, pressed, greyed out.
import { type Look, type State, type Style, type Theme } from '../../game/kit/screens';

const NAMED: Record<string, string> = { ink: 'ink', panel: 'panel', soft: 'soft', accent: 'accent', onAccent: 'onaccent', outline: 'outline' };
const COLOUR = /^(#[0-9a-f]{3,8}|[A-Za-z][A-Za-z0-9]*)(?:\s+(\d{1,3})%)?$/i;
/** a colour as CSS, or null: it is none. Only these are ever written into a style, so a file can say nothing else there */
export function colour(c: string | undefined, t: Pick<Theme, 'colours'>): string | null {
  const m = COLOUR.exec(c?.trim() ?? ''); if (!m) return null;
  const base = m[1].startsWith('#') ? ([4, 5, 7, 9].includes(m[1].length) ? m[1] : null) : m[1] === 'none' ? 'transparent' : Object.hasOwn(NAMED, m[1]) ? `var(--gs-${NAMED[m[1]]})` : t.colours && Object.hasOwn(t.colours, m[1]) ? colour(t.colours[m[1]].startsWith('#') ? t.colours[m[1]] : '', t) : null;
  return base && m[2] ? `color-mix(in srgb, ${base} ${Math.min(100, Number(m[2]))}%, transparent)` : base;
}
/** a file under public/, as an address */
export const fileAt = (src: string): string => `${import.meta.env.BASE_URL}${src.replace(/^\//, '')}`;
const urlOf = (src: string): string => `url("${encodeURI(fileAt(src)).replace(/["\\()]/g, (c) => `%${c.charCodeAt(0).toString(16)}`)}")`;
const n = (v: number | undefined): v is number => typeof v === 'number' && Number.isFinite(v);

function css(l: Look, t: Theme): string {
  const o: string[] = [], c = (k: string, v: string | undefined): void => { const x = colour(v, t); if (x) o.push(`${k}:${x}`); };
  c('background-color', l.bg); c('color', l.ink);
  if (l.edge !== undefined || n(l.edgeW) || l.shadow) {
    // (drawn inside, so an edge moves nothing)
    const e = colour(l.edge, t) ?? (n(l.edgeW) ? 'var(--gs-outline)' : null), w = l.edgeW ?? 1, s = l.shadow && l.shadow.blur > 0 ? `0 ${Number(l.shadow.y) || 0}px ${Number(l.shadow.blur)}px ${colour(l.shadow.colour, t) ?? 'rgb(0 0 0 / .4)'}` : undefined;
    const all = [...(e && w > 0 ? [`inset 0 0 0 ${w}px ${e}`] : []), ...(s ? [s] : [])]; o.push(`box-shadow:${all.join(',') || 'none'}`);
  }
  if (n(l.round)) o.push(`border-radius:${l.round}px`);
  if (n(l.pad as number)) o.push(`padding:${l.pad as number}px`); else if (Array.isArray(l.pad)) o.push(`padding:${Number(l.pad[0]) || 0}px ${Number(l.pad[1]) || 0}px`);
  if (n(l.font)) o.push(`font-size:${l.font}px`); if (n(l.weight)) o.push(`font-weight:${l.weight}`);
  if (l.align) o.push(`text-align:${l.align === 'middle' ? 'center' : l.align === 'right' ? 'right' : 'left'}`);
  if (n(l.solid)) o.push(`opacity:${Math.max(0, Math.min(1, l.solid))}`);
  if (l.pic) o.push(`background-image:${urlOf(l.pic)}`, 'background-position:center', 'background-repeat:no-repeat', `background-size:${l.picFit === 'contain' ? 'contain' : l.picFit === 'stretch' ? '100% 100%' : 'cover'}`);
  return o.join(';');
}
const ON: Record<State, string> = { hover: ':hover', chosen: '.gs-chosen', focus: ':focus-visible', press: ':active', off: '.gs-no' };
const ORDER: State[] = ['hover', 'chosen', 'focus', 'press', 'off'];
const only = (s: Style): Look => { const { hover: _h, press: _p, focus: _f, chosen: _c, off: _o, if: _i, ...l } = s; return l; };
/** a named style with the part's own over it */
export function lookOf(t: Theme, style: string | undefined, own: Style | undefined): Style | null {
  const a = style && t.styles && Object.hasOwn(t.styles, style) ? t.styles[style] : undefined; if (!a) return own ?? null; if (!own) return a;
  const o: Style = { ...a, ...own }; for (const k of ORDER) if (a[k] || own[k]) o[k] = { ...a[k], ...own[k] };
  if (a.if || own.if) o.if = [...(a.if ?? []), ...(own.if ?? [])]; return o;
}

/** the looks of one panel, in a sheet of its own inside it */
export class Looks {
  readonly el = document.createElement('style');
  private readonly had = new Map<string, string>();
  constructor(private readonly t: Theme) {}
  /** the class a look has; its conditions are classes c0, c1… beside it, put on by who draws it. `press`: it is something that is pressed */
  of(s: Style, press: boolean): string {
    const key = JSON.stringify(s) + +press; let k = this.had.get(key); if (k) return k;
    k = `gl${this.had.size}`; this.had.set(key, k);
    const at = `.gs-root.gs-root .${k}`, out: string[] = [], put = (on: string, l: Look | undefined, more = ''): void => { const c = l ? css(l, this.t) : ''; if (c || more) out.push(`${at}${on}{${[c, more].filter(Boolean).join(';')}}`); };
    // (a pressed thing of the game's is turned over where the keys are, ink and ground: one with a ground of its own keeps the ink it has)
    put('', only(s), press && (s.bg || s.pic) && !s.ink ? 'color:inherit' : '');
    s.if?.forEach((c, i) => put(`.c${i}`, c.look));
    for (const st of ORDER) {
      // (one with a ground of its own and no word on its states is still seen to be pointed at, and to have the keys)
      const more = press && !s[st] ? (st === 'hover' && (s.bg || s.pic) ? 'filter:brightness(1.14)' : st === 'focus' && (s.bg || s.pic) ? 'outline:2px solid var(--gs-accent);outline-offset:2px' : st === 'off' ? 'opacity:.45' : '') : '';
      if (st === 'hover') { const had = out.length; put(`${ON.hover}:not(.gs-no)`, s.hover, more); if (out.length > had) out.push(`@media (hover:hover){${out.pop()}}`); }
      else put(st === 'press' ? ':active:not(.gs-no)' : ON[st], s[st], more);
    }
    this.el.textContent += out.join('\n') + '\n';
    return k;
  }
}
