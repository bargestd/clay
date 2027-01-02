// What is dropped where in the dock: a tab carried out of the rail or off a panel's head, or a window carried by its
// head (Kobina, 26 Dec 2026: "drag a dock tab out of the rail and it becomes a window", "drag a window over a group and
// drop it, docking it back"). The elements say what they are with data-dock-group (a panel or a cluster of the rail;
// 'new' for the empty place that shows while something is carried) and, for the rail's buttons, data-dock-tab. The
// marks are set on the elements directly while the pointer moves: React draws nothing until the drop.
import { feel, feelSnap } from '../../platform/haptics';
export interface Drop { group: string; before: string | null }

const placed = feelSnap();
let marked: HTMLElement | null = null, ghost: HTMLDivElement | null = null;
const unmark = () => { if (marked) { delete marked.dataset.drop; marked = null; } };
const mark = (el: HTMLElement, how: string) => { if (marked !== el) unmark(); el.dataset.drop = how; marked = el; };

/** the place under a point that would take tab `id`, or none; it is lit */
export function hoverAt(x: number, y: number, id: string): Drop | null {
  document.body.classList.add('fr-carry');
  // (what is carried lies under the pointer too: looked through)
  const el = document.elementsFromPoint(x, y).find((e) => !e.closest('.dfw, .fr-ghost'))?.closest<HTMLElement>('[data-dock-group]');
  if (!el) { unmark(); placed(null); return null; }
  const group = el.dataset.dockGroup!;
  const tabs = [...el.querySelectorAll<HTMLElement>('[data-dock-tab]')].filter((t) => t.dataset.dockTab !== id);
  const before = tabs.find((t) => { const r = t.getBoundingClientRect(); return r.height > 0 && y < r.top + r.height / 2; });
  if (before) mark(before, 'before');
  else if (tabs.length) mark(tabs[tabs.length - 1], 'after');
  else mark(el, 'in');
  placed(`${group} ${before?.dataset.dockTab ?? ''}`);
  return { group, before: before?.dataset.dockTab ?? null };
}
/** the drag is over: where it lands, with every mark put away */
export function dropAt(x: number, y: number, id: string): Drop | null {
  const to = x < 0 ? null : hoverAt(x, y, id);
  unmark();
  placed(null);
  if (to) feel('step');
  showGhost(null);
  document.body.classList.remove('fr-carry');
  return to;
}
/** what is carried, under the pointer (null: nothing) */
export function showGhost(name: string | null, x = 0, y = 0): void {
  if (!name) { ghost?.remove(); ghost = null; return; }
  if (!ghost) {
    ghost = document.createElement('div');
    ghost.className = 'fr-ghost';
    document.body.appendChild(ghost);
  }
  ghost.textContent = name;
  ghost.style.transform = `translate(${x + 12}px, ${y + 8}px)`;
}

/** carry a tab from a press on it: `land` gets the group it was let go over, or none and the point (a window there);
 *  `still` is a press that went nowhere */
export function carryTab(e: { button: number; pointerId: number; clientX: number; clientY: number }, id: string, name: string,
  land: (to: Drop | null, at: { x: number; y: number }) => void, still?: () => void): void {
  if (e.button !== 0) return;
  const x0 = e.clientX, y0 = e.clientY;
  let going = false;
  const move = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return;
    if (!going && Math.hypot(ev.clientX - x0, ev.clientY - y0) < 5) return;
    if (!going) feel('snap');
    going = true;
    showGhost(name, ev.clientX, ev.clientY);
    ghost?.classList.toggle('win', !hoverAt(ev.clientX, ev.clientY, id));
  };
  const end = () => {
    removeEventListener('pointermove', move, true);
    removeEventListener('pointerup', up, true);
    removeEventListener('pointercancel', stop, true);
    removeEventListener('keydown', key, true);
  };
  const stop = () => { end(); dropAt(-1, -1, id); };
  const up = (ev: PointerEvent) => {
    if (ev.pointerId !== e.pointerId) return;
    end();
    if (!going) { still?.(); return; }
    land(dropAt(ev.clientX, ev.clientY, id), { x: ev.clientX, y: ev.clientY });
  };
  const key = (ev: KeyboardEvent) => { if (ev.key === 'Escape' && going) { ev.preventDefault(); ev.stopImmediatePropagation(); stop(); } };
  addEventListener('pointermove', move, true);
  addEventListener('pointerup', up, true);
  addEventListener('pointercancel', stop, true);
  addEventListener('keydown', key, true);
}
