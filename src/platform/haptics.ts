// A touch under the finger: one place for all of it. In the desktop apps on a Mac it is the trackpad's own feedback (apps/desktop/haptics);
// on a phone or a tablet the buzz its browser has (web-haptics, fetched only there); elsewhere nothing. When something
// lines up, is picked up, turned over or comes to a step or an end; never for every press or every move.
//   snap   the lighter: it has lined up with something (a corner, a mark, the next place in a list), or is taken hold of
//   step   a level is reached: an end, the middle, a switch turned over, a thing let go in its place
//   no     two short ones (`feelNo`): what was asked for cannot be done
import type { WebHaptics } from 'web-haptics';
import { inText } from './appMenu';

export type Feel = 'snap' | 'step';
const native = (globalThis as { __clayHaptic?: (kind: string) => unknown }).__clayHaptic;
let on = true, last = -1e9, lastStep = -1e9, buzz: WebHaptics | null | undefined;

/** whether there is any to be had here */
export const canFeel = (): boolean => !!native || (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches);
/** Settings' switch (src/editor/frame/prefs.ts) */
export const setFeel = (to: boolean): void => { on = to; };
export function feel(kind: Feel): void {
  const t = performance.now();
  // (two at once are one, and a fast drag over many is not a rattle; an end or a level is not lost to a mark just before it)
  if (!on || t - (kind === 'step' ? lastStep : last) < 40 || !canFeel()) return;
  last = t; if (kind === 'step') lastStep = t;
  if (native) { native(kind); return; }
  if (buzz === undefined) { buzz = null; void import('web-haptics').then((m) => { buzz = new m.WebHaptics(); }).catch(() => {}); return; }
  void buzz?.trigger(kind === 'snap' ? 8 : 12, { intensity: 0.5 });
}
/** the pointer's last press, and what it was on; a key since, and there is no finger on the trackpad to feel anything */
let pressed = -1e9, under: Element | null = null, no = -1e9;
/** what the pointer asked for cannot be done: something locked or greyed, a drop or a wire that is not taken. (In the editor: src/editor/refuse.ts, which says why) */
export function feelNo(): void {
  const t = performance.now();
  if (t - pressed > 1500 || t - no < 400) return;
  no = t; feel('step'); window.setTimeout(() => feel('step'), 90);
}
/** for a thing that is sized by dragging: holds what is asked for between `lo` and `hi`, and is felt as it gets to either, and as it passes `home` (its size as it came) */
export function feelSize(from: number, lo: number, hi: number, home?: number): (v: number) => number {
  let was = from;
  return (v) => {
    const now = Math.max(Math.min(lo, hi), Math.min(hi, v));
    if (now !== was) { if (now === hi || now <= lo) feel('step'); else if (home !== undefined && was !== home && (was - home) * (now - home) <= 0) feel('snap'); }
    return was = now;
  };
}
/** for a thing that is dragged: told at each move what it has lined up with (null: nothing), it is felt once as it gets there */
export function feelSnap(): (at: string | number | null) => void {
  let was: string | number | null = null;
  return (at) => { if (at !== was && at !== null) feel('snap'); was = at; };
}

/** what of the page is felt by itself, and what is added to it later with it: nothing here is asked for by name.
 *  - a slider (an input of type range, or role="slider"): its ends, the middle of one that goes either way, the value it was picked up at, its
 *    `data-home` (what it is by itself); between them its steps, or where those are too many to tell apart, round marks as on a ruler
 *  - a switch or a check box turned over by the pointer
 *  - a field that a press puts the cursor in
 *  - a row, tab or card that is dragged (the browser's own drags): picked up, each place that would take it, let go in one.
 *  - a drop that is not taken, a press on what is greyed
 *  - a graph's wire: a socket it fits, joined to it, and one it does not
 *  What drags with the pointer itself says so with `feelSnap`, and what sizes something with `feelSize` (src/editor/frame/dockDrag.ts, src/editor/ui/panel/Panel.tsx) */
export function feelPage(): void {
  const at = (e: Event, what: string): Element | null => (e.target instanceof Element ? e.target.closest(what) : null);
  sliders();
  addEventListener('pointerdown', (e) => { pressed = performance.now(); under = e.target instanceof Element ? e.target : null; if (e.button === 0 && at(e, ':disabled, [aria-disabled="true"]')) feelNo(); }, true);
  addEventListener('keydown', () => { pressed = -1e9; }, true);
  // (a press of the keys has no finger on the trackpad: a click made by one has no count)
  addEventListener('click', (e) => {
    const el = at(e, '[role="switch"], [role="checkbox"], [role="menuitemcheckbox"]');
    if (e.detail > 0 && el && !el.matches(':disabled, [aria-disabled="true"]')) feel('step');
  }, true);
  addEventListener('change', (e) => { if (e.target instanceof HTMLInputElement && e.target.type === 'checkbox' && performance.now() - pressed < 1500) feel('step'); }, true);
  addEventListener('focusin', (e) => { if (e.target instanceof Element && inText(e.target) && performance.now() - pressed < 300 && (e.target.contains(under) || under?.closest('label')?.contains(e.target))) feel('snap'); }, true);

  const ROW = '[draggable="true"], [role="treeitem"], [role="option"], [role="tab"], li';
  // (`over`: the place that would take it now. `from`: the row that is carried, which says no to itself)
  let over: Element | string | null = null, from: Element | null = null, no = false;
  addEventListener('dragstart', (e) => { over = from = at(e, ROW); no = false; window.setTimeout(() => { if (!e.defaultPrevented) feel('snap'); }); }, true);
  // (whether a place takes it is known once the page has had the event)
  const taken = (e: DragEvent): boolean => e.defaultPrevented && e.dataTransfer?.dropEffect !== 'none';
  addEventListener('dragover', (e) => { const row = at(e, ROW); window.setTimeout(() => { const to = taken(e) ? row ?? 'a place' : null; no = !to && (!from || row !== from); if (to && to !== over) feel('snap'); over = to; }); }, true);
  addEventListener('drop', (e) => { window.setTimeout(() => { if (e.defaultPrevented) feel('step'); }); }, true);
  addEventListener('dragend', (e) => { if (e.dataTransfer?.dropEffect === 'none' && no) { pressed = performance.now(); feelNo(); } from = null; }, true);

  // a graph's wire (React Flow marks the socket it has found, and whether it fits)
  const wire = feelSnap(); let to: Element | null = null, asked = 0;
  addEventListener('pointermove', (e) => {
    if (!e.buttons || asked || !under?.closest('.react-flow__handle')) return;
    asked = requestAnimationFrame(() => { asked = 0; to = document.querySelector('.react-flow__handle.connectingto:not(.connectingfrom)'); wire(to?.classList.contains('valid') ? `${to.getAttribute('data-nodeid')} ${to.getAttribute('data-handleid')}` : null); });
  }, true);
  addEventListener('pointerup', () => { if (asked) { cancelAnimationFrame(asked); asked = 0; } if (to) { if (to.classList.contains('valid')) feel('step'); else { pressed = performance.now(); feelNo(); } } to = null; wire(null); }, true);
}
/** how far apart a slider's marks are: 1, 2 or 5 of a ten, and no more than 20 of them */
export function markStep(lo: number, hi: number, step: number): number {
  const least = (hi - lo) / 20, ten = 10 ** Math.floor(Math.log10(least)), nice = [1, 2, 5, 10].map((n) => n * ten).find((n) => n >= least * 0.999)!;
  return step >= least * 0.999 ? step : nice;
}
function sliders(): void {
  const num = (el: Element, ...names: string[]): number => { for (const n of names) { const v = el.getAttribute(n); if (v !== null && v !== '') return Number(v); } return NaN; };
  let held: { el: Element; from: number; at: number; mark: number; see?: MutationObserver } | null = null;
  const value = (el: Element): number => (el instanceof HTMLInputElement ? el.valueAsNumber : num(el, 'aria-valuenow'));
  const moved = (): void => {
    if (!held) return;
    const { el, from, at } = held, v = value(el);
    if (!Number.isFinite(v) || v === at) return;
    held.at = v;
    const lo = num(el, 'min', 'aria-valuemin'), hi = num(el, 'max', 'aria-valuemax');
    if (v === lo || v === hi) { held.mark = v; feel('step'); return; }
    for (const mark of [lo < 0 && hi > 0 ? 0 : NaN, num(el, 'data-home'), from]) if (v === mark || (at - mark) * (v - mark) < 0) { held.mark = mark; feel('step'); return; }
    if (!(hi > lo)) return;
    // (the mark it has come to or gone over; the one felt last is not felt again until another has been, so a hand held still on it is quiet)
    const gap = markStep(lo, hi, num(el, 'step', 'data-step')), k = (x: number): number => (x - lo) / gap;
    const near = v > at ? Math.floor(k(v) + 1e-6) : Math.ceil(k(v) - 1e-6), crossed = v > at ? near > k(at) + 1e-6 : near < k(at) - 1e-6, mark = lo + near * gap;
    if (crossed && !(Math.abs(mark - held.mark) < gap / 2)) { held.mark = mark; feel('snap'); }
  };
  const let_go = (): void => { held?.see?.disconnect(); held = null; };
  addEventListener('pointerdown', (e) => {
    let_go();
    const el = e.target instanceof Element ? e.target.closest('input[type="range"], [role="slider"]') : null;
    if (!el || e.button !== 0) return;
    const v = value(el);
    held = { el, from: v, at: v, mark: NaN };
    if (!(el instanceof HTMLInputElement)) { held.see = new MutationObserver(moved); held.see.observe(el, { attributes: true, attributeFilter: ['aria-valuenow'] }); }
  }, true);
  addEventListener('input', (e) => { if (held && e.target === held.el) moved(); }, true);
  for (const k of ['pointerup', 'pointercancel']) addEventListener(k, let_go, true);
}
