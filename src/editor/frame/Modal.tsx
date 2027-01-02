// The window over everything that asks for attention: Settings, Assets, Sounds, a new script, a name, a question (Kobina, 2 Jan 2027: "the settings
// window uses the same modal as the assets and sounds right?"). One for the whole editor: it dims what is under it, is carried by its head, closes with
// Esc, its cross or a press beside it, and where `sizes` is given it is sized from any edge. With a `name`, where it was put and its size are kept.
import { useLayoutEffect, useRef, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode, type RefObject } from 'react';
import { drag } from './resize';
import { feelSize } from '../../platform/haptics';
import { setFrame, useFrame, type ModalAt } from './prefs';

/** so far from the middle at most: a piece of its head stays on the screen */
const near = (at: HTMLElement, x: number, y: number): { x: number; y: number } => {
  const el = at.querySelector<HTMLElement>('.fr-mod') ?? at, w = el.offsetWidth, h = el.offsetHeight, over = (innerWidth + w) / 2 - 160, up = (innerHeight - h) / 2;
  return { x: Math.round(Math.max(-over, Math.min(over, x))), y: Math.round(Math.max(-up, Math.min((innerHeight + h) / 2 - 60, y))) };
};
const EDGES = [['n', 0, -1], ['s', 0, 1], ['w', -1, 0], ['e', 1, 0], ['nw', -1, -1], ['ne', 1, -1], ['sw', -1, 1], ['se', 1, 1]] as const;
const keep = (name: string | undefined, p: ModalAt): void => { if (name) { const m = useFrame.getState().modals; setFrame({ modals: { ...m, [name]: { ...m[name], ...p } } }); } };

/** what its head says of itself */
export const MODAL_HEAD = 'Drag to move; double-click for the middle';

export interface ModalProps {
  close(): void;
  /** kept under this name; none: it is in the middle each time */
  name?: string;
  /** sized from its edges: how large it is at first, and never smaller than */
  sizes?: { w: number; h: number; least: { w: number; h: number } };
  /** the dimmed page behind it */
  veil?: RefObject<HTMLDivElement | null>;
  /** before Esc closes it: true, and it does not */
  onEsc?(): boolean;
  /** the window itself: an element with `fr-mod` and a `header` of its own */
  children: ReactNode;
}
export function Modal({ close, name, sizes, veil, onEsc, children }: ModalProps) {
  const own = useRef<HTMLDivElement>(null), win = useRef<HTMLDivElement>(null), moved = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
  const kept = useFrame((s) => (name ? s.modals[name] : undefined)), at = kept?.at, size = sizes && { w: kept?.size?.w ?? sizes.w, h: kept?.size?.h ?? sizes.h };
  // (where it was carried to, its head always within reach: the screen may be another by now)
  useLayoutEffect(() => {
    const el = win.current; if (!el) return;
    if (name) moved.current = at ?? { x: 0, y: 0 };
    const set = (): void => { const p = near(el, moved.current.x, moved.current.y); el.style.translate = `${p.x}px ${p.y}px`; };
    set(); addEventListener('resize', set);
    return () => removeEventListener('resize', set);
  }, [name, at, size?.w, size?.h]);
  /** the press was on its head, and on none of the head's buttons and fields */
  const head = (e: { target: EventTarget }): HTMLElement | null => { const t = e.target as HTMLElement, h = t.closest('header'); return h && win.current?.contains(h) && h.parentElement?.classList.contains('fr-mod') && !t.closest('button, input, textarea, label, select, a') ? h : null; };
  const carry = (e: RPointerEvent<HTMLElement>): void => {
    const el = win.current; if (!el || !head(e)) return;
    const from = near(el, moved.current.x, moved.current.y); let now = from;
    drag(e, (dx, dy) => { now = near(el, from.x + dx, from.y + dy); el.style.translate = `${now.x}px ${now.y}px`; }, () => { moved.current = now; keep(name, { at: now }); });
  };
  const middle = (e: { target: EventTarget }): void => { const el = win.current; if (!el || !head(e)) return; moved.current = { x: 0, y: 0 }; el.style.translate = '0px 0px'; keep(name, { at: undefined }); };
  // (it grows about its own middle, so an edge pulled a little moves the other as far: twice the pull)
  const pull = (sx: number, sy: number) => (e: RPointerEvent<HTMLElement>): void => {
    const el = win.current; if (!el || !sizes) return;
    const w0 = el.offsetWidth, h0 = el.offsetHeight, wide = feelSize(w0, sizes.least.w, innerWidth - 48, sizes.w), high = feelSize(h0, sizes.least.h, innerHeight - 48, sizes.h);
    let now: { w: number; h: number } | null = null;
    drag(e, (dx, dy) => { now = { w: wide(Math.round(w0 + 2 * dx * sx)), h: high(Math.round(h0 + 2 * dy * sy)) }; el.style.width = `${now.w}px`; el.style.height = `${now.h}px`; }, () => { if (now) keep(name, { size: now }); });
  };
  const key = (e: KeyboardEvent): void => { e.stopPropagation(); if (e.key === 'Escape' && !onEsc?.()) close(); };
  return (
    <div ref={veil ?? own} className="fr-veil clay" onPointerDown={(e) => { e.stopPropagation(); if (e.target === e.currentTarget) close(); }} onClick={(e) => e.stopPropagation()} onKeyDown={key}>
      <div ref={win} className={`fr-wsz ${sizes ? 'sized' : ''}`} style={size && { width: size.w, height: size.h }} onPointerDown={carry} onDoubleClick={(e) => { e.stopPropagation(); middle(e); }}>
        {sizes && EDGES.map(([k, x, y]) => <div key={k} className={`fr-wrz ${k}`} title="Drag to size; double-click for its first size" onPointerDown={pull(x, y)} onDoubleClick={() => keep(name, { size: undefined })} />)}
        {children}
      </div>
    </div>
  );
}
