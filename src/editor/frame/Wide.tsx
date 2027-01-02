// Assets and Sounds, each a window over the view or a pane along the bottom, by Settings (Kobina, 26 Dec 2026: "assets
// should be in a modal, sound tab same"). What they hold is their panels' own, drawn once into its slot
// (src/editor/ui/dockFloat.tsx), so moving one keeps its state. One placed or carried out closes the window: the
// view is what is wanted next. The game's graphs can be along the bottom too (./graphView.ts).
import { useEffect, useLayoutEffect, useRef } from 'react';
import { drag } from './resize';
import { Icon } from '@sculptor/ui/icons';
import { SlotHost, tabInfo } from '../ui/dockFloat';
import { LibraryActs } from '../modules/placedAssets';
import { BrowseFind, ViewButtons } from './Browser';
import { look } from './browse';
import { GRAPHS, lowBarAt, showGraphs } from './graphView';
import { closeModal, FRAME_DEFAULTS, openWide, setFrame, setWhere, useFrame, useOpenNow, type Wide } from './prefs';

/** open on the category the toolbox asked for (Buildings) */
function useSection(id: Wide | 'graphs' | null): void {
  const page = useOpenNow((s) => s.page);
  useEffect(() => {
    if (id !== 'assets' || page !== 'Buildings') return;
    useOpenNow.setState({ page: 'ui' });
    look('assets', { cat: 'Buildings', q: '' });
  }, [id, page]);
}
/** the buttons at the head: Assets' own */
const Acts = ({ id }: { id: Wide }) => (id === 'assets' ? <LibraryActs done={(at) => look('assets', { cat: 'All', q: '', at })} /> : null);

/** so far from the middle at most: a piece of its head stays on the screen */
const near = (el: HTMLElement, x: number, y: number): { x: number; y: number } => {
  const w = el.offsetWidth, h = el.offsetHeight, over = (innerWidth + w) / 2 - 160, up = (innerHeight - h) / 2;
  return { x: Math.round(Math.max(-over, Math.min(over, x))), y: Math.round(Math.max(-up, Math.min((innerHeight + h) / 2 - 60, y))) };
};

export function WideWindow() {
  const id = useOpenNow((s) => (s.modal === 'assets' || s.modal === 'sound' ? s.modal : null));
  const ref = useRef<HTMLDivElement>(null), win = useRef<HTMLDivElement>(null), size = useFrame((s) => s.wide), at = useFrame((s) => s.wideAt);
  useSection(id);
  // (heard on the element: what the window holds is drawn into it through a portal, so React's own events pass it by)
  useEffect(() => {
    const el = ref.current;
    if (!id || !el) return;
    // a converted car set down and flown to: the view is what was asked for
    const click = (e: Event) => { if ((e.target as HTMLElement).closest?.('.car-thumb, .car-acts button')) closeModal(); };
    // carried out of the window: it steps aside, once the browser has taken the card's picture
    const start = () => { setTimeout(() => el.classList.add('aside'), 0); };
    const end = (e: DragEvent) => { el.classList.remove('aside'); if (e.dataTransfer?.dropEffect !== 'none') closeModal(); };
    el.addEventListener('click', click); el.addEventListener('dragstart', start); el.addEventListener('dragend', end);
    return () => { el.removeEventListener('click', click); el.removeEventListener('dragstart', start); el.removeEventListener('dragend', end); };
  }, [id]);
  // (where it was carried to, its head always within reach: the screen may be another by now)
  useLayoutEffect(() => {
    const el = win.current;
    if (!id || !el) return;
    const set = () => { const p = near(el, at?.x ?? 0, at?.y ?? 0); el.style.translate = `${p.x}px ${p.y}px`; };
    set(); addEventListener('resize', set);
    return () => removeEventListener('resize', set);
  }, [id, at, size]);
  if (!id) return null;
  const t = tabInfo(id);
  /** by its head, as any window (Kobina, 2 Jan 2027) */
  const carry = (e: React.PointerEvent<HTMLElement>) => {
    const el = win.current;
    if (!el || (e.target as HTMLElement).closest('button, input, label, select, a')) return;
    const from = near(el, at?.x ?? 0, at?.y ?? 0);
    let now = from;
    drag(e, (dx, dy) => { now = near(el, from.x + dx, from.y + dy); el.style.translate = `${now.x}px ${now.y}px`; }, () => setFrame({ wideAt: now }));
  };
  // (it grows about its own middle, so an edge pulled a little moves the other as far: twice the pull)
  const pull = (sx: number, sy: number) => (e: React.PointerEvent<HTMLElement>) => {
    const el = win.current;
    if (!el) return;
    const w0 = el.offsetWidth, h0 = el.offsetHeight, clamp = (v: number, lo: number, hi: number) => Math.round(Math.max(Math.min(lo, hi), Math.min(hi, v)));
    let now: { w: number; h: number } | null = null;
    drag(e, (dx, dy) => {
      now = { w: clamp(w0 + 2 * dx * sx, 680, innerWidth - 48), h: clamp(h0 + 2 * dy * sy, 380, innerHeight - 48) };
      el.style.width = `${now.w}px`; el.style.height = `${now.h}px`;
    }, () => { if (now) setFrame({ wide: now }); });
  };
  return (
    <div ref={ref} className="fr-veil" onPointerDown={(e) => { if (e.target === e.currentTarget) closeModal(); }}>
      <div ref={win} className="fr-wsz" style={size ? { width: size.w, height: size.h } : undefined}>
       {([['n', 0, -1], ['s', 0, 1], ['w', -1, 0], ['e', 1, 0], ['nw', -1, -1], ['ne', 1, -1], ['sw', -1, 1], ['se', 1, 1]] as const).map(([k, x, y]) => (
         <div key={k} className={`fr-wrz ${k}`} title="Drag to size; double-click for its first size" onPointerDown={pull(x, y)} onDoubleClick={() => setFrame({ wide: FRAME_DEFAULTS.wide })} />))}
      <div className="fr-mod fr-wide" role="dialog" aria-modal="true" aria-label={t.title}>
        <header onPointerDown={carry} onDoubleClick={(e) => { if (!(e.target as HTMLElement).closest('button, input, label, select, a')) setFrame({ wideAt: null }); }} title="Drag to move; double-click for the middle"><h2>{t.title}</h2><BrowseFind id={id} /><ViewButtons id={id} /><Acts id={id} />
          <button type="button" className="fr-ib" title="Keep it along the bottom instead" aria-label="Keep it along the bottom instead" onClick={() => setWhere(id, 'bottom')}><Icon name="popOut" size={14} /></button>
          <button type="button" className="fr-ib" title="Close (Esc)" aria-label="Close" onClick={closeModal}><Icon name="x" /></button></header>
        <SlotHost id={id} className="dock-group-body su-thin" />
      </div>
     </div>
    </div>
  );
}

export function LowPane() {
  const low = useOpenNow((s) => s.low), h = useFrame((s) => s.lowH), as = useFrame((s) => s.assets), so = useFrame((s) => s.sound), gr = useFrame((s) => s.graphs);
  const ref = useRef<HTMLElement>(null);
  useSection(low);
  if (!low) return null;
  const pull = (e: React.PointerEvent<HTMLElement>) => {
    const el = ref.current;
    if (!el) return;
    const h0 = el.offsetHeight, max = Math.max(200, innerHeight - 360);
    let now = h0;
    drag(e, (_x, dy) => { now = Math.round(Math.max(140, Math.min(max, h0 - dy))); el.style.height = `${now}px`; }, () => setFrame({ lowH: now }));
  };
  return (
    <section ref={ref} className="fr-low" style={{ height: h }} aria-label={tabInfo(low).title}>
      <div className="fr-lowrz" role="separator" aria-orientation="horizontal" onPointerDown={pull} onDoubleClick={() => setFrame({ lowH: 300 })} title="Drag to size; double-click for its first height" />
      <header>
        {(['assets', 'sound'] as const).filter((w) => w === low || (w === 'assets' ? as : so) === 'bottom').map((w) => (
          <button key={w} type="button" className={`fr-ltab ${w === low ? 'on' : ''}`} onClick={() => openWide(w)}><Icon name={tabInfo(w).icon} size={14} />{tabInfo(w).title}</button>
        ))}
        {(low === GRAPHS || gr === 'bottom') && <button type="button" className={`fr-ltab ${low === GRAPHS ? 'on' : ''}`} onClick={() => showGraphs('bottom')}><Icon name={tabInfo(GRAPHS).icon} size={14} />{tabInfo(GRAPHS).title}</button>}
        {/* (the graph's own bar comes into the head: GraphEditor.tsx) */}
        {low === GRAPHS ? <div ref={lowBarAt} className="gx-lowbar" /> : <>
          <BrowseFind id={low} />
          <ViewButtons id={low} low /><Acts id={low} />
          <button type="button" className="fr-ib" title="Open it as a window instead" aria-label="Open it as a window instead" onClick={() => { setWhere(low, 'window'); openWide(low); }}><Icon name="popOut" size={14} /></button>
        </>}
        <button type="button" className="fr-ib" title="Close" aria-label="Close" onClick={() => useOpenNow.setState({ low: null })}><Icon name="x" /></button>
      </header>
      <SlotHost id={low} className="dock-group-body su-thin" />
    </section>
  );
}
