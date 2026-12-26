// The toolbox's tooltips (Kobina, 6 Nov 2026: "hovering over a tool in the root tool list should show a tool tip and
// its short cut if available"): a card under the button with the tool's name, its key, how it is used and, greyed out,
// why it cannot be used here. One layer for the whole editor, mounted once by the toolbar: any element with `data-tip`
// (its name; `data-tip-key`, `data-tip-hint`, `data-tip-off` the rest: tipAttrs) shows it. The first after a short
// rest under the pointer, the next ones at once while the pointer runs along the toolbox; a press, a key, a scroll or
// the pointer leaving puts it away. Portalled to the body, in the hint cards' look (.hint-pop), so it is never clipped.
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useFrame } from '../frame/prefs';

export interface Tip { name: string; key?: string; hint?: string; off?: string; side?: 'right' | 'left' }

/** the attributes that give an element its tooltip (and its accessible name) */
export function tipAttrs(t: Tip): Record<string, string | undefined> {
  return { 'data-tip': t.name, 'data-tip-key': t.key, 'data-tip-hint': t.hint, 'data-tip-off': t.off, 'data-tip-side': t.side, 'aria-label': t.name };
}

/** how long it rests first, by Settings (none: never) */
const FIRST_MS = { on: 90, slow: 600, off: 0 };
/** a tooltip put away less than this long ago: the next one shows at once */
const WARM_MS = 400;

const tipOf = (el: HTMLElement): Tip => ({
  name: el.dataset.tip ?? '', key: el.dataset.tipKey || undefined, hint: el.dataset.tipHint || undefined, off: el.dataset.tipOff || undefined,
  side: (el.dataset.tipSide as Tip['side']) || undefined,
});

export default function ToolTips() {
  const [now, setNow] = useState<{ tip: Tip; at: DOMRect } | null>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const card = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let over: HTMLElement | null = null, timer = 0, hidAt = -1e9, pressed: HTMLElement | null = null, showing = false;
    const hide = () => {
      clearTimeout(timer);
      if (showing) { showing = false; hidAt = performance.now(); setNow(null); }
    };
    const show = (el: HTMLElement) => {
      if (!el.isConnected || el !== over || !el.dataset.tip) return;
      showing = true;
      setNow({ tip: tipOf(el), at: el.getBoundingClientRect() });
    };
    const onOver = (e: PointerEvent) => {
      if (e.pointerType === 'touch') return;
      const el = (e.target as Element | null)?.closest?.('[data-tip]') as HTMLElement | null;
      if (el === over) return;
      over = el;
      clearTimeout(timer);
      if (!el || el === pressed) { hide(); return; }
      pressed = null;
      const tips = useFrame.getState().tips;
      if (tips === 'off') return;
      // (one showing, or put away a moment ago: this one at once)
      if (showing || performance.now() - hidAt < WARM_MS) show(el);
      else timer = window.setTimeout(() => show(el), FIRST_MS[tips]);
    };
    const onDown = (e: PointerEvent) => { pressed = (e.target as Element | null)?.closest?.('[data-tip]') as HTMLElement | null; hide(); };
    const onLeave = (e: PointerEvent) => { if (!e.relatedTarget) { over = null; hide(); } };
    addEventListener('pointerover', onOver, true);
    addEventListener('pointerdown', onDown, true);
    document.documentElement.addEventListener('pointerleave', onLeave);
    addEventListener('keydown', hide, true);
    addEventListener('wheel', hide, { capture: true, passive: true });
    addEventListener('blur', hide);
    return () => {
      clearTimeout(timer);
      removeEventListener('pointerover', onOver, true);
      removeEventListener('pointerdown', onDown, true);
      document.documentElement.removeEventListener('pointerleave', onLeave);
      removeEventListener('keydown', hide, true);
      removeEventListener('wheel', hide, true);
      removeEventListener('blur', hide);
    };
  }, []);

  // under the button, its middle on the button's, kept on the screen (over the button when there is no room below)
  useLayoutEffect(() => {
    const el = card.current;
    if (!now || !el) { setPos(null); return; }
    const w = el.offsetWidth, h = el.offsetHeight, r = now.at, m = 8;
    // (beside a button of the toolbox or the dock's rail)
    if (now.tip.side) {
      setPos({ left: now.tip.side === 'right' ? r.right + 9 : r.left - w - 9, top: Math.max(m, Math.min(innerHeight - h - m, r.top + r.height / 2 - 14)) });
      return;
    }
    const left = Math.max(m, Math.min(innerWidth - w - m, r.left + r.width / 2 - w / 2));
    const below = r.bottom + 6;
    setPos({ left, top: below + h + m <= innerHeight ? below : Math.max(m, r.top - h - 6) });
  }, [now]);

  if (!now) return null;
  const { tip } = now;
  return createPortal(
    <div ref={card} role="tooltip" className={`hint-pop tool-tip ${pos ? '' : 'hint-pop-unplaced'}`} style={pos ?? { left: 0, top: 0 }}>
      <div className="tool-tip-head">
        <b>{tip.name}</b>
        {tip.key && <kbd className="tool-tip-key">{tip.key}</kbd>}
      </div>
      {tip.hint && <div className="tool-tip-hint">{tip.hint}</div>}
      {tip.off && <div className="tool-tip-off">Not available: {tip.off}</div>}
    </div>,
    document.body,
  );
}
