// Assets and Sounds, each a window over the view or a pane along the bottom, by Settings (Kobina, 26 Dec 2026: "assets
// should be in a modal, sound tab same"). What they hold is their panels' own, drawn once into its slot
// (src/editor/ui/dockFloat.tsx), so moving one keeps its state. A card clicked or carried out closes the window: the
// view is what is wanted next.
import { useEffect, useRef } from 'react';
import { useEditor } from '@sculptor/state/store';
import { Icon } from '@sculptor/ui/icons';
import { SlotHost, tabInfo } from '../ui/dockFloat';
import { closeModal, openWide, setFrame, setWhere, useFrame, useOpenNow, type Wide } from './prefs';

/** open the section the toolbox asked for (Buildings) */
function useSection(id: Wide | null, ref: React.RefObject<HTMLElement | null>): void {
  const page = useOpenNow((s) => s.page);
  useEffect(() => {
    if (id !== 'assets' || page !== 'Buildings') return;
    useOpenNow.setState({ page: 'ui' });
    const t = window.setTimeout(() => {
      const b = [...(ref.current?.querySelectorAll<HTMLButtonElement>('.section-title') ?? [])].find((x) => x.textContent?.includes('Buildings'));
      if (b?.getAttribute('aria-expanded') === 'false') b.click();
      b?.scrollIntoView({ block: 'start' });
    }, 30);
    return () => clearTimeout(t);
  }, [id, page, ref]);
}

export function WideWindow() {
  const id = useOpenNow((s) => (s.modal === 'assets' || s.modal === 'sound' ? s.modal : null));
  const ref = useRef<HTMLDivElement>(null);
  useSection(id, ref);
  // (heard on the element: what the window holds is drawn into it through a portal, so React's own events pass it by)
  useEffect(() => {
    const el = ref.current;
    if (!id || !el) return;
    const card = (e: Event) => (e.target as HTMLElement).closest?.('.asset-card, .sound-card');
    let t = 0;
    // a card that put a tool in hand, or a sound in the city: on to the view (a moment later: a second click on it edits its model)
    const click = (e: Event) => {
      // (a converted car set down and flown to: the view is what was asked for)
      if ((e.target as HTMLElement).closest?.('.car-thumb, .car-acts button')) { closeModal(); return; }
      if (!card(e)) return;
      clearTimeout(t);
      t = window.setTimeout(() => { if (id === 'sound' || String(useEditor.getState().activeTool).startsWith('place.')) closeModal(); }, 260);
    };
    const twice = () => clearTimeout(t);
    // carried out of the window: it steps aside, once the browser has taken the card's picture
    const start = () => { setTimeout(() => el.classList.add('aside'), 0); };
    const end = (e: DragEvent) => { el.classList.remove('aside'); if (e.dataTransfer?.dropEffect !== 'none') closeModal(); };
    el.addEventListener('click', click); el.addEventListener('dblclick', twice); el.addEventListener('dragstart', start); el.addEventListener('dragend', end);
    return () => { clearTimeout(t); el.removeEventListener('click', click); el.removeEventListener('dblclick', twice); el.removeEventListener('dragstart', start); el.removeEventListener('dragend', end); };
  }, [id]);
  if (!id) return null;
  const t = tabInfo(id);
  return (
    <div ref={ref} className="fr-veil" onPointerDown={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
      <div className="fr-mod" role="dialog" aria-modal="true" aria-label={t.title}>
        <header><Icon name={t.icon} size={16} /><h2>{t.title}</h2>
          <button type="button" className="fr-ib" title="Keep it along the bottom instead" aria-label="Keep it along the bottom instead" onClick={() => setWhere(id, 'bottom')}><Icon name="popOut" size={14} /></button>
          <button type="button" className="fr-ib" title="Close (Esc)" aria-label="Close" onClick={closeModal}><Icon name="x" /></button></header>
        <SlotHost id={id} className="dock-group-body su-thin" />
      </div>
    </div>
  );
}

export function LowPane() {
  const low = useOpenNow((s) => s.low), h = useFrame((s) => s.lowH), as = useFrame((s) => s.assets), so = useFrame((s) => s.sound);
  const ref = useRef<HTMLElement>(null);
  useSection(low, ref);
  if (!low) return null;
  const drag = (e: React.PointerEvent<HTMLDivElement>) => {
    const el = ref.current, grip = e.currentTarget;
    if (e.button !== 0 || !el) return;
    e.preventDefault();
    const y0 = e.clientY, h0 = el.offsetHeight, max = Math.max(200, innerHeight - 360);
    let now = h0;
    grip.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => { now = Math.round(Math.max(140, Math.min(max, h0 + y0 - ev.clientY))); el.style.height = `${now}px`; };
    const up = () => { grip.removeEventListener('pointermove', move); grip.removeEventListener('pointerup', up); grip.removeEventListener('pointercancel', up); setFrame({ lowH: now }); };
    grip.addEventListener('pointermove', move); grip.addEventListener('pointerup', up); grip.addEventListener('pointercancel', up);
  };
  return (
    <section ref={ref} className="fr-low" style={{ height: h }} aria-label={tabInfo(low).title}>
      <div className="fr-lowrz" role="separator" aria-orientation="horizontal" onPointerDown={drag} onDoubleClick={() => setFrame({ lowH: 300 })} title="Drag to size; double-click for its first height" />
      <header>
        {(['assets', 'sound'] as const).filter((w) => w === low || (w === 'assets' ? as : so) === 'bottom').map((w) => (
          <button key={w} type="button" className={`fr-ltab ${w === low ? 'on' : ''}`} onClick={() => openWide(w)}><Icon name={tabInfo(w).icon} size={14} />{tabInfo(w).title}</button>
        ))}
        <span className="fr-sp" />
        <button type="button" className="fr-ib" title="Open it as a window instead" aria-label="Open it as a window instead" onClick={() => { setWhere(low, 'window'); openWide(low); }}><Icon name="popOut" size={14} /></button>
        <button type="button" className="fr-ib" title="Close" aria-label="Close" onClick={() => useOpenNow.setState({ low: null })}><Icon name="x" /></button>
      </header>
      <SlotHost id={low} className="dock-group-body su-thin" />
    </section>
  );
}
