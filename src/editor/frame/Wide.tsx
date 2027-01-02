// Assets and Sounds, each a window over the view or a pane along the bottom, by Settings (Kobina, 26 Dec 2026: "assets
// should be in a modal, sound tab same"). What they hold is their panels' own, drawn once into its slot
// (src/editor/ui/dockFloat.tsx), so moving one keeps its state. One placed or carried out closes the window: the
// view is what is wanted next. The game's graphs can be along the bottom too (./graphView.ts).
import { useEffect, useRef } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { SlotHost, tabInfo } from '../ui/dockFloat';
import { LibraryActs } from '../modules/placedAssets';
import { BrowseFind, ViewButtons } from './Browser';
import { look } from './browse';
import { LowBox } from './LowPane';
import { Modal, MODAL_HEAD } from './Modal';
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

export function WideWindow() {
  const id = useOpenNow((s) => (s.modal === 'assets' || s.modal === 'sound' ? s.modal : null));
  const ref = useRef<HTMLDivElement>(null);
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
  if (!id) return null;
  const t = tabInfo(id);
  return (
    <Modal close={closeModal} name="wide" sizes={{ w: 1120, h: 720, least: { w: 680, h: 380 } }} veil={ref}>
      <div className="fr-mod fr-wide" role="dialog" aria-modal="true" aria-label={t.title}>
        <header title={MODAL_HEAD}><h2>{t.title}</h2><BrowseFind id={id} /><ViewButtons id={id} /><Acts id={id} />
          <button type="button" className="fr-ib" title="Keep it along the bottom instead" aria-label="Keep it along the bottom instead" onClick={() => setWhere(id, 'bottom')}><Icon name="popOut" size={14} /></button>
          <button type="button" className="fr-ib" title="Close (Esc)" aria-label="Close" onClick={closeModal}><Icon name="x" /></button></header>
        <SlotHost id={id} className="dock-group-body su-thin" />
      </div>
    </Modal>
  );
}

export function LowPane() {
  const low = useOpenNow((s) => s.low), h = useFrame((s) => s.lowH), as = useFrame((s) => s.assets), so = useFrame((s) => s.sound), gr = useFrame((s) => s.graphs);
  useSection(low);
  if (!low) return null;
  return (
    <LowBox label={tabInfo(low).title} h={h} first={FRAME_DEFAULTS.lowH} size={(lowH) => setFrame({ lowH })} head={<>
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
        <button type="button" className="fr-ib" title="Close" aria-label="Close" onClick={() => useOpenNow.setState({ low: null })}><Icon name="x" /></button></>}>
      <SlotHost id={low} className="dock-group-body su-thin" />
    </LowBox>
  );
}
