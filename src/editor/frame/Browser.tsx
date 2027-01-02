// The Assets and Sounds windows (docs/editor/08-visual-style.md, Windows and the bottom pane): the categories at the left,
// the cards, and the picked one at the right; what can be done with it is in the foot. A click picks; Place, a
// double-click or Enter on the picked one puts its tool in hand and leaves for the view; a card also drags into the view.
import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { look, useBrowse, type Act, type BrowseItem, type BrowsePage } from './browse';
import { BigPic, Pic } from './Pic';
import { ARR, arrOf, closeModal, FRAME_DEFAULTS, setArr, placedNow, setFrame, star, useFrame, useOpenNow, type Arr, type ArrKey, type Wide } from './prefs';
import { drag } from './resize';
import { feelSize } from '../../platform/haptics';

/** the search over it, in the window's head or the bottom pane's */
export function BrowseFind({ id }: { id: Wide }) {
  const { q, count } = useBrowse((s) => s[id]);
  return (
    <label className="fr-bfind"><Icon name="fr.search" size={13} />
      <input value={q} placeholder={`Search ${count || ''} ${id === 'sound' ? 'sounds' : 'assets'}`} aria-label={id === 'sound' ? 'Search sounds' : 'Search assets'}
        onChange={(e) => look(id, { q: e.target.value })} onKeyDown={(e) => { if (e.key === 'Escape' && q) { e.stopPropagation(); look(id, { q: '' }); } }} />
      {q && <button type="button" className="fr-ib" aria-label="Clear the search" onClick={() => look(id, { q: '' })}><Icon name="x" size={12} /></button>}
    </label>
  );
}

/** a grid or a list, the preview at the side or on top (Kobina, 26 Dec 2026), in the head before Import */
export function ViewButtons({ id, low }: { id: Wide; low?: boolean }) {
  const key: ArrKey = low ? `low${id}` : id, all = useFrame((s) => s.arr), a = { ...ARR[key], ...all[key] }, page = useBrowse((s) => s[id].cat.startsWith('page:') && !s[id].q);
  const one = (icon: string, name: string, p: Partial<Arr>, on: boolean) => (
    <button key={icon} type="button" className={on && !page ? 'on' : ''} aria-label={name} title={page ? 'This page has a layout of its own' : name} aria-pressed={on} disabled={page} onClick={() => setArr(key, p)}><Icon name={icon} size={15} /></button>
  );
  return (
    <>
      <span className="fr-seg fr-vw" role="group" aria-label="Arrangement">{one('fr.cells', 'Grid', { view: 'grid' }, a.view === 'grid')}{one('fr.rows', 'List', { view: 'list' }, a.view === 'list')}</span>
      <span className="fr-seg fr-vw" role="group" aria-label="Preview">{one('fr.side', 'Preview at the side', { split: 'side' }, a.split === 'side')}{one('fr.top', 'Preview on top, the rest running sideways under it', { split: 'top' }, a.split === 'top')}</span>
    </>
  );
}
const CELL = [80, 280], ROW = [28, 80];

export interface CardProps { item: BrowseItem; picked: boolean; attrs: Record<string, unknown>; list: boolean }
function Card({ item, picked, attrs, list }: CardProps) {
  if (list) return <button {...attrs} className={`asset-card as-row ${picked ? 'on' : ''}`}><span className="as-pic"><Pic id={item.id} icon={item.icon} /></span><span className="asset-name">{item.name}</span><em>{plain(item.cat)}</em><small>{item.off ?? item.note}</small></button>;
  return <button {...attrs} className={`asset-card ${picked ? 'on' : ''}`}><span className="as-pic"><Pic id={item.id} icon={item.icon} /></span><span className="asset-name">{item.name}</span></button>;
}

/** ("Accra markets" in a city that is Accra) */
const plain = (c: string): string => { const n = c.replace(/^Accra /, ''); return n[0].toUpperCase() + n.slice(1); };

const STARS = 'Starred', RECENT = 'Placed lately';

/** the line between two panes, to pull: `side` which of them it sizes. Double-click for its first width; the arrow keys too */
function Split({ side, low }: { side: 'cats' | 'info'; low: boolean }) {
  const key = side === 'cats' ? (low ? 'lowCats' : 'cats') : low ? 'lowInfo' : 'info', name = side === 'cats' ? 'categories' : 'preview', now = useFrame((s) => s[key]);
  const [lo, hi] = side === 'cats' ? [120, 340] : [196, 560];
  const fit = (el: HTMLElement, v: number) => Math.round(Math.max(lo, Math.min(hi, el.clientWidth - 240 - (side === 'cats' && el.classList.contains('top') ? 0 : el.querySelector<HTMLElement>(side === 'cats' ? '.fr-bdet' : ':scope > nav')?.offsetWidth ?? 0), v)));
  return (
    <div className={`fr-brz ${side}`} role="separator" aria-orientation="vertical" aria-label={`Width of the ${name}`} aria-valuenow={now} aria-valuemin={lo} aria-valuemax={hi} tabIndex={0}
      title="Drag to size; double-click for its first width" onDoubleClick={() => setFrame({ [key]: FRAME_DEFAULTS[key] })}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowLeft' ? -16 : e.key === 'ArrowRight' ? 16 : 0;
        if (d) { e.preventDefault(); e.stopPropagation(); setFrame({ [key]: fit(e.currentTarget.parentElement!, now + (side === 'cats' ? d : -d)) }); }
      }}
      onPointerDown={(e) => {
        const el = e.currentTarget.parentElement!, w0 = el.querySelector<HTMLElement>(side === 'cats' ? ':scope > nav' : '.fr-bdet')!.offsetWidth;
        const to = feelSize(w0, fit(el, -1e6), fit(el, 1e6), FRAME_DEFAULTS[key]); let w = w0;
        drag(e, (dx) => { w = to(Math.round(w0 + (side === 'cats' ? dx : -dx))); el.style.setProperty(`--${side}`, `${w}px`); }, () => setFrame({ [key]: w }));
      }} />
  );
}

/** the line under the preview when it is on top: its height */
function High({ k }: { k: ArrKey }) {
  const now = useFrame((s) => arrOf(k, s).high), fit = (el: HTMLElement, v: number) => Math.round(Math.max(72, Math.min(el.clientHeight - 130, v)));
  return (
    <div className="fr-brz high" role="separator" aria-orientation="horizontal" aria-label="Height of the preview" aria-valuenow={now} aria-valuemin={72} aria-valuemax={900} tabIndex={0}
      title="Drag to size; double-click for its first height" onDoubleClick={() => setArr(k, { high: ARR[k].high })}
      onKeyDown={(e) => { const d = e.key === 'ArrowUp' ? -16 : e.key === 'ArrowDown' ? 16 : 0; if (d) { e.preventDefault(); e.stopPropagation(); setArr(k, { high: fit(e.currentTarget.parentElement!, now + d) }); } }}
      onPointerDown={(e) => {
        const el = e.currentTarget.parentElement!, h0 = el.querySelector<HTMLElement>('.fr-bdet')!.offsetHeight;
        const to = feelSize(h0, fit(el, -1e6), fit(el, 1e6), ARR[k].high); let h = h0;
        drag(e, (_x, dy) => { h = to(Math.round(h0 + dy)); el.style.setProperty('--high', `${h}px`); }, () => setArr(k, { high: h }));
      }} />
  );
}

/** a line of what the picked asset is: its size, its triangles */
function Facts({ id }: { id: string }) {
  const [t, setT] = useState('');
  useEffect(() => {
    let gone = false;
    setT('');
    if (!id.startsWith('asset:')) return;
    void import('../assetPics').then((m) => m.factsOf(id.slice(6))).then((f) => {
      if (f && !gone) setT([f.size.map((v) => (v < 10 ? v.toFixed(v < 1 ? 2 : 1) : Math.round(v))).join(' × ') + ' m', f.tris && `${f.tris.toLocaleString('en')} triangles`].filter(Boolean).join('. '));
    });
    return () => { gone = true; };
  }, [id]);
  return t ? <p className="fr-t3">{t}</p> : null;
}

export function Browser({ id, items, pages = [], draw: Draw = Card, acts, foot }: {
  id: Wide; items: BrowseItem[]; pages?: BrowsePage[]; draw?: (p: CardProps) => ReactNode;
  /** the picked one's other buttons (icons in the foot, before Place), and what more is said of it */
  acts?: (i: BrowseItem) => Act[]; foot?: (i: BrowseItem) => ReactNode;
}) {
  const { q, cat, at } = useBrowse((s) => s[id]), grid = useRef<HTMLDivElement>(null);
  useEffect(() => { look(id, { count: items.length }); }, [id, items.length]);
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const found = words.length ? items.filter((i) => { const t = `${i.name} ${i.cat} ${i.words ?? ''}`.toLowerCase(); return words.every((w) => t.includes(w)); }) : items;
  const low = useOpenNow((s) => s.low) === id, wd = useFrame((s) => (low ? s.lowCats : s.cats)), wi = useFrame((s) => (low ? s.lowInfo : s.info));
  const key: ArrKey = low ? `low${id}` : id, kept = useFrame((s) => s.arr), arr = { ...ARR[key], ...kept[key] }, list_ = arr.view === 'list', top = arr.split === 'top';
  const stars = useFrame((s) => s.stars), recent = useFrame((s) => s.recent), assets = id === 'assets';
  // (his own lists over the city's categories, while there is something in them)
  const own: Record<string, BrowseItem[]> = assets ? { [STARS]: found.filter((i) => stars.includes(i.id)), [RECENT]: recent.flatMap((r) => found.filter((i) => i.id === r)) } : {};
  const cats = [...new Set(items.map((i) => i.cat))], page = words.length ? undefined : pages.find((p) => p.id === cat);
  // (a search with nothing in the chosen category looks through them all)
  const here = page || cat === 'All' ? found : own[cat] ? own[cat] : !cats.includes(cat) ? found : found.filter((i) => i.cat === cat), list = here.length ? here : found, wide = list === found;
  const pick = list.find((i) => i.id === at) ?? list.find((i) => i.on) ?? list[0];
  useEffect(() => { grid.current?.scrollTo(0, 0); }, [cat, q]);
  // (laid out another way: the picked one stays in sight)
  useEffect(() => { grid.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', inline: 'nearest' }); }, [arr.view, arr.split]);
  // running sideways, a wheel that turns up and down goes along it
  useEffect(() => {
    const el = grid.current;
    if (!el || !top) return;
    const turn = (e: WheelEvent) => { if (!e.ctrlKey && Math.abs(e.deltaY) > Math.abs(e.deltaX)) { e.preventDefault(); el.scrollLeft += e.deltaY; } };
    el.addEventListener('wheel', turn, { passive: false });
    return () => el.removeEventListener('wheel', turn);
  }, [top, !page]);
  const place = (i: BrowseItem) => { if (!i.off && i.place() !== false) { if (assets) placedNow(i.id); closeModal(); } };
  const row = (name: string, n: number | null, on: boolean) => (
    <button key={name} type="button" data-cat={name} className={on ? 'on' : ''} aria-current={on || undefined} disabled={n === 0} onClick={() => look(id, { cat: name })}>
      <span>{pages.find((p) => p.id === name)?.name ?? plain(name)}</span>{n !== null && <small>{n}</small>}</button>
  );
  return (
    <div className={`fr-br ${id === 'sound' ? 'sounds' : ''} ${page ? '' : `${top ? 'top' : 'side'} ${list_ ? 'rows' : 'cells'}`}`}
      style={{ '--cats': `${wd}px`, '--info': `${wi}px`, '--cell': `${arr.cell}px`, '--row': `${arr.row}px`, '--high': `${arr.high}px` } as CSSProperties}>
      <nav className="su-thin" aria-label="Categories">
        {row('All', found.length, !page && wide)}
        {Object.entries(own).map(([c, l]) => l.length > 0 && row(c, l.length, !page && !wide && c === cat))}
        {cats.map((c) => row(c, found.filter((i) => i.cat === c).length, !page && !wide && c === cat))}
        {!words.length && pages.length > 0 && <hr />}
        {!words.length && pages.map((p) => row(p.id, null, p === page))}
      </nav>
      <Split side="cats" low={low} />
      {page ? <div className="fr-bpage su-thin" key={page.id}><page.Component /></div> : (
        <>
          <div ref={grid} className="fr-bgrid su-thin">
            {list.map((i) => <Draw key={i.id} item={i} picked={i === pick} list={list_} attrs={{
              type: 'button', title: i.off ?? `${i.name}: double-click to place it, or drag it into the view`, 'data-item': i.id, 'aria-pressed': i === pick, draggable: !i.off,
              onDragStart: (e: DragEvent) => { e.dataTransfer.setData('text/plain', i.id); e.dataTransfer.effectAllowed = 'copy'; },
              onClick: (e: React.MouseEvent) => { if (e.detail === 0 && i === pick) place(i); else look(id, { at: i.id }); }, onDoubleClick: () => place(i),
            }} />)}
            {!list.length && <p className="fr-t3">Nothing by that name.</p>}
          </div>
          <footer className="fr-bft">
            <span>{list.length} {assets ? (list.length === 1 ? 'asset' : 'assets') : list.length === 1 ? 'sound' : 'sounds'}</span>
            <Icon name={list_ ? 'fr.rows' : 'fr.pic'} size={12} />
            <input type="range" min={(list_ ? ROW : CELL)[0]} max={(list_ ? ROW : CELL)[1]} step={list_ ? 2 : 4} value={list_ ? arr.row : arr.cell} aria-label={list_ ? 'Row height' : 'Cell size'}
              title={`${list_ ? 'Row height' : 'Cell size'}; double-click for its first`} onChange={(e) => setArr(key, { [list_ ? 'row' : 'cell']: Number(e.target.value) })} onDoubleClick={() => setArr(key, list_ ? { row: ARR[key].row } : { cell: ARR[key].cell })} />
            <Icon name={list_ ? 'fr.rows' : 'fr.pic'} size={17} />
            {pick && [...(pick.acts ?? []), ...(pick.off ? [] : acts?.(pick) ?? [])].map((a) => (
              <button key={a.icon} type="button" className="fr-ib" aria-label={a.label} title={a.off ? `${a.label}: ${a.off}` : a.title ? `${a.label}. ${a.title}` : a.label} disabled={!!a.off} onClick={a.run}><Icon name={a.icon} size={15} /></button>))}
            <button type="button" className="fr-pri" disabled={!pick || !!pick.off} title={pick ? pick.off || `Place ${pick.name}: then click the ground` : undefined} onClick={() => pick && place(pick)}>Place</button>
          </footer>
          {top ? <High k={key} /> : <Split side="info" low={low} />}
          <aside className="fr-bdet su-thin">
            {pick && (
              <>
                <div className="fr-bbig">{assets ? <BigPic id={pick.id} icon={pick.icon} /> : <Icon name={pick.icon} />}</div>
                <div className="fr-btx"><div className="fr-bh"><h3>{pick.name}</h3>
                  {assets && !pick.off && <button type="button" className={`fr-ib ${stars.includes(pick.id) ? 'on' : ''}`} aria-pressed={stars.includes(pick.id)} aria-label="Star it" title={stars.includes(pick.id) ? 'Take its star away' : 'Star it: kept in a list of its own'} onClick={() => star(pick.id)}><Icon name="fr.star" size={15} /></button>}</div>
                <p>{[plain(pick.cat), pick.note].filter(Boolean).join('. ')}</p>
                {assets && <Facts id={pick.id} />}
                {pick.off && <p className="fr-t3">{pick.off}</p>}
                {foot?.(pick)}
                </div>
              </>
            )}
          </aside>
        </>
      )}
    </div>
  );
}
