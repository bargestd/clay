// Fly to, in the status bar: a button whose drop-up holds the search and its list (Kobina, 26 Dec 2026: "icon only button
// that triggers drop up"), the search focused as it opens. A WAI-ARIA combobox. `/` opens it from anywhere, arrows
// move, Enter flies, Shift+Enter (or a row's road button) routes there instead (the waypoint: src/ui/waypoint.ts),
// Escape closes. The ranking runs in a worker (src/editor/search); this is the box and the list.
// (It replaces src/ui/menu.ts's box at the top of the page; same keys, same groups, a better search.)
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { useDismissOnOutside } from '@sculptor/ui/useDismissOnOutside';
import { host } from '../host';
import { GROUP, GROUPS, norm, type SearchHit } from '../../search/engine';
import { freshSearch, search, warmSearch } from '../search/client';
import { selectFuelStation } from '../modules/fuel';
import { waypoint } from '../../ui/waypoint';

/** a hit's view: a bookmark's own, close for a building or a junction, wider for a district; a fuel station close,
 *  and selected */
function fly(h: SearchHit): void {
  const g = host();
  if (h.bm) { g.flyToBookmark(h.bm); return; }
  if (h.fuel) { g.flyTo(h.x, h.y, 45, 110); selectFuelStation(h.fuel); return; }
  // (a train: to where it will be when the camera gets there; to its line's middle while the trains are off)
  if (h.train !== undefined && g.flyToTrain(h.train)) return;
  const wide = h.group === GROUP.area || h.group === GROUP.neighbourhood;
  g.flyTo(h.x, h.y, wide ? 330 : 170, wide ? 950 : 450);
}

/** the typed words, marked where they start a word of the name */
function marked(name: string, q: string): ReactNode {
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length) return name;
  const plain = name.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const spans: [number, number][] = [];
  for (const w of words) {
    let at = -1;
    for (let i = plain.indexOf(w); i >= 0; i = plain.indexOf(w, i + 1)) {
      if (i === 0 || !/[a-z0-9]/.test(plain[i - 1])) { at = i; break; }
    }
    if (at >= 0) spans.push([at, at + w.length]);
  }
  if (!spans.length) return name;
  spans.sort((a, b) => a[0] - b[0]);
  const out: ReactNode[] = [];
  let k = 0;
  spans.forEach(([a, b], i) => {
    if (a < k) return;
    if (a > k) out.push(name.slice(k, a));
    out.push(<mark key={i}>{name.slice(a, b)}</mark>);
    k = b;
  });
  out.push(name.slice(k));
  return out;
}

const km = (h: SearchHit): string => {
  const p = host().camera.position;
  const d = Math.hypot(h.x - p.x, h.y + p.z);
  return d < 1000 ? `${Math.round(d / 10) * 10} m` : `${(d / 1000).toFixed(d < 10000 ? 1 : 0)} km`;
};

/** an icon for each of GROUPS, in its order */
const ICON = ['fr.star', 'fr.landmark', 'fr.block', 'pin', 'fr.home', 'pin', 'fr.junction', 'road', 'pin', 'fr.bus', 'fr.fuel', 'fr.train', 'fr.train'];

export default function SearchBox() {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hits, setHits] = useState<SearchHit[]>([]);
  const [active, setActive] = useState(0);
  const input = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null), box = useRef<HTMLDivElement>(null);
  const close = () => { setOpen(false); setQ(''); };
  useDismissOnOutside(open, box, close);
  useEffect(() => { if (open) { freshSearch(); input.current?.focus(); } }, [open]);
  const id = useId();

  useEffect(() => { warmSearch(); }, []);
  // "/" opens it from anywhere (unless already typing somewhere)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.key === '/' && !(t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable))) {
        e.preventDefault();
        setOpen(true);
        input.current?.focus();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, []);
  useEffect(() => {
    if (!open) return;
    search(q, (h) => { setHits(h); setActive(0); });
  }, [q, open]);
  useEffect(() => {
    (list.current?.children[active] as HTMLElement | undefined)?.scrollIntoView({ block: 'nearest' });
  }, [active]);

  /** fly to hit k, or set the waypoint there (the minimap routes to it) */
  const pick = (k: number, route = false) => {
    const h = hits[k];
    if (!h) return;
    close();
    if (route) waypoint.set(h.x, h.y, h.name);
    else fly(h);
  };

  return (
    <div className="status-tool search" ref={box}>
      <button type="button" className={`status-tool-btn ${open ? 'on' : ''}`} aria-label="Fly to a place" title="Fly to a place (/)" aria-haspopup="dialog" aria-expanded={open} onClick={() => (open ? close() : setOpen(true))}>
        <Icon name="search" size={14} />
      </button>
      {open && (
        <div className="fr-fly" role="dialog" aria-label="Fly to a place">
          <ul ref={list} id={`${id}-list`} role="listbox" className="su-thin" aria-label="Places">
            {hits.map((h, k) => (
              <li
                key={`${h.group}|${h.name}|${k}`}
                id={`${id}-${k}`}
                role="option"
                aria-selected={k === active}
                onPointerDown={(e) => { e.preventDefault(); pick(k); }}
                onPointerMove={() => { if (active !== k) setActive(k); }}
              >
                <Icon name={ICON[h.group] ?? 'pin'} size={16} />
                <span>{marked(h.name, q)}{h.as && <i> {marked(h.as, q)}</i>}</span>
                <small>{GROUPS[h.group]}</small><em>{km(h)}</em>
                <button type="button" title="Route to (Shift+Enter)" aria-label={`Route to ${h.name}`} tabIndex={-1}
                  onPointerDown={(e) => { e.preventDefault(); e.stopPropagation(); pick(k, true); }}>
                  <Icon name="fr.route" size={14} />
                </button>
              </li>
            ))}
            {!hits.length && <li className="empty">{q ? 'No place matches' : 'Loading the names…'}</li>}
          </ul>
          <label>
            <Icon name="search" size={14} />
            <input
              ref={input}
              role="combobox"
              aria-label="Fly to a place"
              aria-autocomplete="list"
              aria-expanded
              aria-controls={`${id}-list`}
              aria-activedescendant={hits.length ? `${id}-${active}` : undefined}
              placeholder="Fly to…"
              autoComplete="off"
              spellCheck={false}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                  e.preventDefault();
                  if (hits.length) setActive((a) => (a + (e.key === 'ArrowDown' ? 1 : -1) + hits.length) % hits.length);
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  pick(active, e.shiftKey);
                } else if (e.key === 'Escape') {
                  e.preventDefault();
                  close();
                }
                e.stopPropagation();          // typing never flies the camera or fires the editor's keys
              }}
            />
            <span><kbd>↵</kbd> Fly</span><span><kbd>⇧↵</kbd> Road there</span>
          </label>
        </div>
      )}
    </div>
  );
}
