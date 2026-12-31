// The quick row (Kobina, 31 Dec 2026: "extend the context menu such that we can have a quick horizontal (icon buttons
// only) menu above the context menu ... or even sometimes right after selection shows the quick menu only"): a few icon
// buttons beside the pointer. Any window's: over a right-click menu, as openMenuAt's `above` (<QuickRow>), or alone after
// a selection (openQuick), when it takes no focus, so the keys still reach what was selected, and goes with the next
// press, wheel or Escape. First used by the car editor's panels (./VehiclesLibrary.tsx).
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { create } from 'zustand';
import { closeContextMenu } from '@sculptor/ui/ContextMenu';
import { Icon } from '@sculptor/ui/icons';
import { tipAttrs } from './ToolTip';
import './quickMenu.css';

/** one button: its icon (the registry's), its name and what it does as the tooltip; `on`: what is so now; `off`: why it can not */
export interface QuickItem { readonly id: string; readonly name: string; readonly icon: string; readonly hint?: string; readonly on?: boolean; readonly off?: string; readonly run: () => void }
/** the row: its name for a screen reader, and its groups, a hairline between them */
export interface Quick { readonly label: string; readonly groups: readonly (readonly QuickItem[])[] }

export function QuickRow({ quick, done }: { quick: Quick; done: () => void }) {
  return (
    <div className="qm-row" role="toolbar" aria-label={quick.label}>
      {quick.groups.filter((g) => g.length).map((g) => (
        <div key={g[0].id} className="qm-group">{g.map((x) => (
          <button key={x.id} type="button" className={x.on ? 'on' : ''} aria-pressed={x.on} aria-disabled={!!x.off} {...tipAttrs({ name: x.name, hint: x.hint, off: x.off })}
            onClick={() => { if (x.off) return; done(); x.run(); }}><Icon name={x.icon} size={20} /></button>
        ))}</div>
      ))}
    </div>
  );
}

/** a quick row to stand over a right-click menu */
export const quickAbove = (quick: Quick) => <QuickRow quick={quick} done={closeContextMenu} />;

const useQuick = create<{ quick: Quick | null; x: number; y: number }>(() => ({ quick: null, x: 0, y: 0 }));
/** the row alone, over the point (the window's px) */
export const openQuick = (quick: Quick, at: { x: number; y: number }) => useQuick.setState({ quick, ...at });
export const closeQuick = () => { if (useQuick.getState().quick) useQuick.setState({ quick: null }); };

const EDGE = 8, OFF = 16;

export function QuickMenuHost() {
  const { quick, x, y } = useQuick(), ref = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{ left: number; top: number } | null>(null);
  // (over the point and clear of what was clicked; under it where there is no room over)
  useLayoutEffect(() => {
    const el = ref.current;
    if (!quick || !el) { setAt(null); return; }
    const w = el.offsetWidth, h = el.offsetHeight, W = document.documentElement.clientWidth;
    setAt({ left: Math.max(EDGE, Math.min(W - w - EDGE, x - w / 2)), top: y - h - OFF >= EDGE ? y - h - OFF : y + OFF });
  }, [quick, x, y]);
  useEffect(() => {
    if (!quick) return;
    const away = (e: Event) => { if (!ref.current?.contains(e.target as Node)) closeQuick(); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') closeQuick(); };
    addEventListener('pointerdown', away, true); addEventListener('wheel', away, { capture: true, passive: true }); addEventListener('keydown', esc, true); addEventListener('resize', closeQuick);
    return () => { removeEventListener('pointerdown', away, true); removeEventListener('wheel', away, true); removeEventListener('keydown', esc, true); removeEventListener('resize', closeQuick); };
  }, [quick]);
  if (!quick) return null;
  return createPortal(<div className="ctx-root"><div ref={ref} className={`qm-alone ${at ? '' : 'qm-unplaced'}`} style={at ?? undefined}><QuickRow quick={quick} done={closeQuick} /></div></div>, document.body);
}
