// Where the keys and the gamepad go on a panel: to the nearest thing that way, by where it stands on the screen as it is pressed (edges, not middles; how
// far off to the side counts more than how far on). Past the last of a column it is the first again; a grid ends at its edge.
const STOPS = 'button, input, select, .gs-page, .gs-reads, .gs-press[role="button"]';
export const UP = 0, DOWN = 1, LEFT = 2, RIGHT = 3;
export const stopsOf = (el: HTMLElement): HTMLElement[] => [...el.querySelectorAll<HTMLElement>(STOPS)].filter((e) => e.offsetParent !== null && !(e as HTMLButtonElement).disabled && !e.closest('[inert]'));

export function nearest(from: HTMLElement, l: readonly HTMLElement[], way: number): HTMLElement | null {
  const a = from.getBoundingClientRect(), over = way < 2, on = way === DOWN || way === RIGHT;
  // (lo and hi along the way gone, s0 and s1 across it: every way as if it were down)
  const lo = (r: DOMRect): number => (over ? (on ? r.top : -r.bottom) : on ? r.left : -r.right), hi = (r: DOMRect): number => (over ? (on ? r.bottom : -r.top) : on ? r.right : -r.left);
  const s0 = (r: DOMRect): number => (over ? r.left : r.top), s1 = (r: DOMRect): number => (over ? r.right : r.bottom);
  let best: HTMLElement | null = null, far = Infinity, beside = false, first: HTMLElement | null = null, most = Infinity;
  for (const e of l) {
    if (e === from || e.contains(from) || from.contains(e)) continue;
    const r = e.getBoundingClientRect(), side = Math.max(0, s0(r) - s1(a), s0(a) - s1(r)), mid = Math.abs(s0(r) + s1(r) - s0(a) - s1(a)) / 2, gap = lo(r) - hi(a);
    if (gap >= -2) { const d = Math.max(0, gap) + side * 3 + mid * 0.05; if (d < far) { far = d; best = e; } continue; }
    if (over && Math.min(r.bottom, a.bottom) - Math.max(r.top, a.top) > Math.min(r.height, a.height) / 2) { beside = true; continue; }
    const d = lo(r) + side * 3 + mid * 0.05; if (d < most) { most = d; first = e; }
  }
  return best ?? (over && !beside ? first : null);
}
/** the tabs looked at: those round what has the keys, else the first on the panel */
export function tabsOf(el: HTMLElement): HTMLButtonElement[] {
  const now = document.activeElement, t = now && el.contains(now) ? now.closest('.gs-tabs') : null, bar = (t ?? [...el.querySelectorAll<HTMLElement>('.gs-tabs')].find((x) => x.offsetParent !== null))?.querySelector(':scope > .gs-tabbar');
  return bar ? [...bar.querySelectorAll<HTMLButtonElement>('button')] : [];
}
/** what scrolls round the one that has the keys, or the first that can */
export function scrollerOf(el: HTMLElement): HTMLElement | null {
  const can = (e: HTMLElement): boolean => e.scrollHeight > e.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(e).overflowY);
  for (let e = document.activeElement as HTMLElement | null; e && el.contains(e); e = e.parentElement) if (can(e)) return e;
  return [...el.querySelectorAll<HTMLElement>('.gs-list, .gs-scroll, .gs-page, .gs-panel')].find((e) => e.offsetParent !== null && can(e)) ?? null;
}
/** left and right on a slider or a choice, from a gamepad: as the browser's own keys do */
export function nudge(e: Element | null, by: number): boolean {
  if (e instanceof HTMLInputElement && e.type === 'range') { if (by > 0) e.stepUp(); else e.stepDown(); e.dispatchEvent(new Event('input', { bubbles: true })); return true; }
  if (e instanceof HTMLSelectElement) { const k = Math.max(0, Math.min(e.options.length - 1, e.selectedIndex + by)); if (k !== e.selectedIndex) { e.selectedIndex = k; e.dispatchEvent(new Event('change', { bubbles: true })); } return true; }
  return false;
}
