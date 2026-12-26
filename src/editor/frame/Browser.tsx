// The Assets and Sounds windows (docs/editor/08-visual-style.md, Windows and the bottom pane): the categories at the left,
// the cards, and the picked one at the right with the window's one light button. A click picks; the button, a
// double-click or Enter on the picked one puts its tool in hand and leaves for the view; a card also drags into the view.
import { useEffect, useRef, type DragEvent, type ReactNode } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { look, useBrowse, type BrowseItem, type BrowsePage } from './browse';
import { closeModal, type Wide } from './prefs';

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
  return <button {...attrs} className={`asset-card ${picked ? 'on' : ''}`}><span className="as-pic"><Icon name={item.icon} /></span><span className="asset-name">{item.name}</span></button>;
}

/** ("Accra markets" in a city that is Accra) */
const plain = (c: string): string => { const n = c.replace(/^Accra /, ''); return n[0].toUpperCase() + n.slice(1); };

export function Browser({ id, items, pages = [], draw: Draw = Card, big, foot }: {
  id: Wide; items: BrowseItem[]; pages?: BrowsePage[]; draw?: (p: CardProps) => ReactNode;
  /** the picked one's picture, and what goes under its button */
  big?: (i: BrowseItem) => ReactNode; foot?: (i: BrowseItem) => ReactNode;
}) {
  const { q, cat, at } = useBrowse((s) => s[id]), grid = useRef<HTMLDivElement>(null);
  useEffect(() => { look(id, { count: items.length }); }, [id, items.length]);
  const words = q.toLowerCase().trim().split(/\s+/).filter(Boolean);
  const found = words.length ? items.filter((i) => { const t = `${i.name} ${i.cat} ${i.words ?? ''}`.toLowerCase(); return words.every((w) => t.includes(w)); }) : items;
  const cats = [...new Set(items.map((i) => i.cat))], page = words.length ? undefined : pages.find((p) => p.id === cat);
  // (a search with nothing in the chosen category looks through them all)
  const here = page || cat === 'All' || !cats.includes(cat) ? found : found.filter((i) => i.cat === cat), list = here.length ? here : found, wide = list === found;
  const pick = list.find((i) => i.id === at) ?? list.find((i) => i.on) ?? list[0];
  useEffect(() => { grid.current?.scrollTo(0, 0); }, [cat, q]);
  const place = (i: BrowseItem) => { if (!i.off && i.place() !== false) closeModal(); };
  const row = (name: string, n: number | null, on: boolean) => (
    <button key={name} type="button" data-cat={name} className={on ? 'on' : ''} aria-current={on || undefined} disabled={n === 0} onClick={() => look(id, { cat: name })}>
      <span>{pages.find((p) => p.id === name)?.name ?? plain(name)}</span>{n !== null && <small>{n}</small>}</button>
  );
  return (
    <div className={`fr-br ${id === 'sound' ? 'sounds' : ''}`}>
      <nav className="su-thin" aria-label="Categories">
        {row('All', found.length, !page && wide)}
        {cats.map((c) => row(c, found.filter((i) => i.cat === c).length, !page && !wide && c === cat))}
        {!words.length && pages.length > 0 && <hr />}
        {!words.length && pages.map((p) => row(p.id, null, p === page))}
      </nav>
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
          <aside className="fr-bdet su-thin">
            {pick && (
              <>
                <div className="fr-bbig">{big?.(pick) ?? <Icon name={pick.icon} />}</div>
                <h3>{pick.name}</h3>
                <p>{[plain(pick.cat), pick.note].filter(Boolean).join('. ')}</p>
                {pick.off && <p className="fr-t3">{pick.off}</p>}
                <span className="fr-sp" />
                {pick.acts?.map((a) => <button key={a.label} type="button" className="fr-bt" onClick={a.run}><Icon name={a.icon} size={13} />{a.label}</button>)}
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
