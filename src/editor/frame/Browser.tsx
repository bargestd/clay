// The Assets and Sounds windows (docs/editor/08-visual-style.md, Windows and the bottom pane): the categories at the left,
// the cards, and the picked one at the right with the window's one light button. A click picks; the button, a
// double-click or Enter on the picked one puts its tool in hand and leaves for the view; a card also drags into the view.
import { useEffect, useRef, useState, type CSSProperties, type DragEvent, type ReactNode } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { look, useBrowse, type Act, type BrowseItem, type BrowsePage } from './browse';
import { Pic } from './Pic';
import { closeModal, FRAME_DEFAULTS, placedNow, setFrame, star, useFrame, useOpenNow, type Wide } from './prefs';
import { drag } from './resize';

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

export interface CardProps { item: BrowseItem; picked: boolean; attrs: Record<string, unknown> }
function Card({ item, picked, attrs }: CardProps) {
  return <button {...attrs} className={`asset-card ${picked ? 'on' : ''}`}><span className="as-pic"><Pic id={item.id} icon={item.icon} /></span><span className="asset-name">{item.name}</span></button>;
}

/** ("Accra markets" in a city that is Accra) */
const plain = (c: string): string => { const n = c.replace(/^Accra /, ''); return n[0].toUpperCase() + n.slice(1); };

const STARS = 'Starred', RECENT = 'Placed lately';

/** the line between two panes, to pull: `side` which of them it sizes. Double-click for its first width; the arrow keys too */
function Split({ side, low }: { side: 'cats' | 'info'; low: boolean }) {
  const key = side === 'cats' ? (low ? 'lowCats' : 'cats') : low ? 'lowInfo' : 'info', name = side === 'cats' ? 'categories' : 'preview', now = useFrame((s) => s[key]);
  const [lo, hi] = side === 'cats' ? [120, 340] : [196, 560];
  const fit = (el: HTMLElement, v: number) => Math.round(Math.max(lo, Math.min(hi, el.clientWidth - 240 - (el.querySelector<HTMLElement>(side === 'cats' ? '.fr-bdet' : ':scope > nav')?.offsetWidth ?? 0), v)));
  return (
    <div className={`fr-brz ${side}`} role="separator" aria-orientation="vertical" aria-label={`Width of the ${name}`} aria-valuenow={now} aria-valuemin={lo} aria-valuemax={hi} tabIndex={0}
      title="Drag to size; double-click for its first width" onDoubleClick={() => setFrame({ [key]: FRAME_DEFAULTS[key] })}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowLeft' ? -16 : e.key === 'ArrowRight' ? 16 : 0;
        if (d) { e.preventDefault(); e.stopPropagation(); setFrame({ [key]: fit(e.currentTarget.parentElement!, now + (side === 'cats' ? d : -d)) }); }
      }}
      onPointerDown={(e) => {
        const el = e.currentTarget.parentElement!, w0 = el.querySelector<HTMLElement>(side === 'cats' ? ':scope > nav' : '.fr-bdet')!.offsetWidth;
        let w = w0;
        drag(e, (dx) => { w = fit(el, w0 + (side === 'cats' ? dx : -dx)); el.style.setProperty(`--${side}`, `${w}px`); }, () => setFrame({ [key]: w }));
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
  /** the picked one's other buttons, and what more goes over the light one */
  acts?: (i: BrowseItem) => Act[]; foot?: (i: BrowseItem) => ReactNode;
}) {
  const { q, cat, at } = useBrowse((s) => s[id]), grid = useRef<HTMLDivElement>(null);
  useEffect(() => { look(id, { count: items.length }); }, [id, items.length]);
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const found = words.length ? items.filter((i) => { const t = `${i.name} ${i.cat} ${i.words ?? ''}`.toLowerCase(); return words.every((w) => t.includes(w)); }) : items;
  const low = useOpenNow((s) => s.low) === id, wd = useFrame((s) => (low ? s.lowCats : s.cats)), wi = useFrame((s) => (low ? s.lowInfo : s.info));
  const stars = useFrame((s) => s.stars), recent = useFrame((s) => s.recent), assets = id === 'assets';
  // (his own lists over the city's categories, while there is something in them)
  const own: Record<string, BrowseItem[]> = assets ? { [STARS]: found.filter((i) => stars.includes(i.id)), [RECENT]: recent.flatMap((r) => found.filter((i) => i.id === r)) } : {};
  const cats = [...new Set(items.map((i) => i.cat))], page = words.length ? undefined : pages.find((p) => p.id === cat);
  // (a search with nothing in the chosen category looks through them all)
  const here = page || cat === 'All' ? found : own[cat] ? own[cat] : !cats.includes(cat) ? found : found.filter((i) => i.cat === cat), list = here.length ? here : found, wide = list === found;
  const pick = list.find((i) => i.id === at) ?? list.find((i) => i.on) ?? list[0];
  useEffect(() => { grid.current?.scrollTo(0, 0); }, [cat, q]);
  const place = (i: BrowseItem) => { if (!i.off && i.place() !== false) { if (assets) placedNow(i.id); closeModal(); } };
  const row = (name: string, n: number | null, on: boolean) => (
    <button key={name} type="button" data-cat={name} className={on ? 'on' : ''} aria-current={on || undefined} disabled={n === 0} onClick={() => look(id, { cat: name })}>
      <span>{pages.find((p) => p.id === name)?.name ?? plain(name)}</span>{n !== null && <small>{n}</small>}</button>
  );
  return (
    <div className={`fr-br ${id === 'sound' ? 'sounds' : ''}`} style={{ '--cats': `${wd}px`, '--info': `${wi}px` } as CSSProperties}>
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
            {list.map((i) => <Draw key={i.id} item={i} picked={i === pick} attrs={{
              type: 'button', title: i.off ?? `${i.name}: double-click to place it, or drag it into the view`, 'data-item': i.id, 'aria-pressed': i === pick, draggable: !i.off,
              onDragStart: (e: DragEvent) => { e.dataTransfer.setData('text/plain', i.id); e.dataTransfer.effectAllowed = 'copy'; },
              onClick: (e: React.MouseEvent) => { if (e.detail === 0 && i === pick) place(i); else look(id, { at: i.id }); }, onDoubleClick: () => place(i),
            }} />)}
            {!list.length && <p className="fr-t3">Nothing by that name.</p>}
          </div>
          <Split side="info" low={low} />
          <aside className="fr-bdet su-thin">
            {pick && (
              <>
                <div className="fr-bbig">{assets ? <Pic id={pick.id} icon={pick.icon} /> : <Icon name={pick.icon} />}</div>
                <div className="fr-bh"><h3>{pick.name}</h3>
                  {assets && !pick.off && <button type="button" className={`fr-ib ${stars.includes(pick.id) ? 'on' : ''}`} aria-pressed={stars.includes(pick.id)} aria-label="Star it" title={stars.includes(pick.id) ? 'Take its star away' : 'Star it: kept in a list of its own'} onClick={() => star(pick.id)}><Icon name="fr.star" size={15} /></button>}</div>
                <p>{[plain(pick.cat), pick.note].filter(Boolean).join('. ')}</p>
                {assets && <Facts id={pick.id} />}
                {pick.off && <p className="fr-t3">{pick.off}</p>}
                <span className="fr-sp" />
                {[...(pick.acts ?? []), ...(pick.off ? [] : acts?.(pick) ?? [])].map((a) => (
                  <button key={a.icon} type="button" className="fr-bt fr-bact" title={a.off || a.title || a.label} disabled={!!a.off} onClick={a.run}><Icon name={a.icon} size={14} /><span>{a.label}</span></button>))}
                {foot?.(pick)}
                <button type="button" className="fr-pri" disabled={!!pick.off} onClick={() => place(pick)}>Place in the city</button>
              </>
            )}
          </aside>
        </>
      )}
    </div>
  );
}
