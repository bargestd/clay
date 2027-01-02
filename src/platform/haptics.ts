// A touch under the finger: one place for all of it. In the desktop apps on a Mac it is the trackpad's own feedback (apps/desktop/haptics);
// on a phone or a tablet the buzz its browser has (web-haptics, fetched only there); elsewhere nothing. Used sparingly, as Apple asks: when
// something lines up, and when a step or an end is reached, never for a press or for every move.
//   snap   it has lined up with something: a corner, an edge, an angle
//   step   a level is reached: an end, the middle, a notch of a slider of few
import type { WebHaptics } from 'web-haptics';

export type Feel = 'snap' | 'step';
const native = (globalThis as { __clayHaptic?: (kind: string) => unknown }).__clayHaptic;
let on = true, last = -1e9, buzz: WebHaptics | null | undefined;

/** whether there is any to be had here */
export const canFeel = (): boolean => !!native || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
/** Settings' switch (src/editor/frame/prefs.ts) */
export const setFeel = (to: boolean): void => { on = to; };
export function feel(kind: Feel): void {
  const t = performance.now();
  // (two at once are one, and a fast drag over many is not a rattle)
  if (!on || t - last < 40 || !canFeel()) return;
  last = t;
  if (native) { native(kind); return; }
  if (buzz === undefined) { buzz = null; void import('web-haptics').then((m) => { buzz = new m.WebHaptics(); }).catch(() => {}); return; }
  void buzz?.trigger(kind === 'snap' ? 8 : 12, { intensity: 0.5 });
}
/** for a thing that is dragged: told at each move what it has lined up with (null: nothing), it is felt once as it gets there */
export function feelSnap(): (at: string | number | null) => void {
  let was: string | number | null = null;
  return (at) => { if (at !== was && at !== null) feel('snap'); was = at; };
}

/** every slider of the page, those to come with it: an end, the middle of one that goes either way, the value it was picked up at, its `data-home`
 *  (what it is by itself), and each notch where there are few. A slider is an input of type range, or anything with role="slider" */
export function feelSliders(): void {
  const num = (el: Element, ...names: string[]): number => { for (const n of names) { const v = el.getAttribute(n); if (v !== null && v !== '') return Number(v); } return NaN; };
  let held: { el: Element; from: number; at: number; see?: MutationObserver } | null = null;
  const value = (el: Element): number => (el instanceof HTMLInputElement ? el.valueAsNumber : num(el, 'aria-valuenow'));
  const moved = (): void => {
    if (!held) return;
    const { el, from, at } = held, v = value(el);
    if (!Number.isFinite(v) || v === at) return;
    held.at = v;
    const lo = num(el, 'min', 'aria-valuemin'), hi = num(el, 'max', 'aria-valuemax'), step = el instanceof HTMLInputElement ? num(el, 'step') : NaN;
    if (v === lo || v === hi || (hi - lo) / step <= 20) { feel('step'); return; }
    for (const mark of [lo < 0 && hi > 0 ? 0 : NaN, num(el, 'data-home'), from]) if (v === mark || (at - mark) * (v - mark) < 0) { feel('step'); return; }
  };
  const let_go = (): void => { held?.see?.disconnect(); held = null; };
  addEventListener('pointerdown', (e) => {
    let_go();
    const el = e.target instanceof Element ? e.target.closest('input[type="range"], [role="slider"]') : null;
    if (!el || e.button !== 0) return;
    const v = value(el);
    held = { el, from: v, at: v };
    if (!(el instanceof HTMLInputElement)) { held.see = new MutationObserver(moved); held.see.observe(el, { attributes: true, attributeFilter: ['aria-valuenow'] }); }
  }, true);
  addEventListener('input', (e) => { if (held && e.target === held.el) moved(); }, true);
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, let_go, true);
}
