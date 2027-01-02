// A pane along the bottom: its box, sized by its top edge (the city's and every document's), and what a document's two of them hold (./lows.ts).
import { useContext, useRef, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { Icon, registerIcon } from '@sculptor/ui/icons';
import { DockMenuButton, KitCtx, SlotHost, tabInfo } from '../ui/dockFloat';
import { LOW_H, type Low } from './lows';
import { drawn } from './drawn';
import { drag } from './resize';
import { feelSize } from '../../platform/haptics';

registerIcon('fr.under', drawn(['M4 5h16v14H4z', 'M9 5v14', { d: 'M9 14h11', w: 1.15 }]));

export function LowBox({ label, h, first, size, className = '', head, children }: { label: string; h: number; /** its height as it came */ first: number; size(h: number): void; className?: string; head: ReactNode; children: ReactNode }) {
  const ref = useRef<HTMLElement>(null);
  const pull = (e: RPointerEvent<HTMLElement>): void => {
    const el = ref.current; if (!el) return;
    const h0 = el.offsetHeight, to = feelSize(h0, 90, Math.max(200, innerHeight - 360), first); let now = h0;
    drag(e, (_x, dy) => { now = to(Math.round(h0 - dy)); el.style.height = `${now}px`; }, () => size(now));
  };
  return (
    <section ref={ref} className={`fr-low ${className}`} style={{ height: h }} aria-label={label}>
      <div className="fr-lowrz" role="separator" aria-orientation="horizontal" onPointerDown={pull} onDoubleClick={() => size(first)} title="Drag to size; double-click for its first height" />
      <header>{head}</header>
      {children}
    </section>
  );
}
/** one of a document's two, where a tab is in it */
export function KitLow({ where }: { where: Low }) {
  const kit = useContext(KitCtx), at = kit.useLow((s) => s.at), on = kit.useLow((s) => s.on[where]), h = kit.useLow((s) => s.h[where]), { show, hide, size } = kit.useLow.getState();
  if (!on || !kit.lows.includes(where) || !kit.info.has(on)) return null;
  const t = tabInfo(on, kit);
  return (
    <LowBox label={t.title} h={h} first={where === 'under' ? LOW_H : 260} size={(n) => size(where, n)} className={where === 'under' ? 'under' : ''} head={<>
      {Object.keys(at).filter((id) => at[id] === where && kit.info.has(id)).map((id) => { const x = tabInfo(id, kit); return <button key={id} type="button" className={`fr-ltab ${id === on ? 'on' : ''}`} aria-pressed={id === on} onClick={() => show(id)}><Icon name={x.icon} size={14} />{x.title}{!!x.count && <small>{x.count}</small>}</button>; })}
      <span className="fr-sp" />{t.acts}
      <DockMenuButton id={on} title={t.title} className="fr-ib" />
      <button type="button" className="fr-ib" title="Hide" aria-label={`Hide ${t.title}`} onClick={() => hide(where)}><Icon name="x" size={14} /></button></>}>
      <SlotHost id={on} className="dock-group-body su-thin" />
    </LowBox>
  );
}
