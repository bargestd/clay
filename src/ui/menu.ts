// Fly-to menu: bookmarks, landmarks, areas and neighbourhoods (the reference viewer's dropdown; M1 turns it into the
// teleport menu).
import type { Bookmark, Landmark, Place } from '../data/manifest';

export type Target =
  | { kind: 'bookmark'; b: Bookmark }
  | { kind: 'place'; p: Place };

export function buildMenu(select: HTMLSelectElement, bookmarks: Bookmark[], landmarks: Landmark[], places: Place[],
  onPick: (t: Target) => void): void {
  const items: Target[] = [];
  const group = (label: string, entries: { name: string; t: Target }[]) => {
    const og = document.createElement('optgroup');
    og.label = label;
    for (const e of entries) {
      const o = document.createElement('option');
      o.value = String(items.length);
      o.textContent = e.name;
      items.push(e.t);
      og.appendChild(o);
    }
    select.appendChild(og);
  };
  group('Bookmarks', bookmarks.map((b) => ({ name: b.name, t: { kind: 'bookmark', b } as Target })));
  const lm = landmarks.filter((l) => l.x !== null && l.y !== null)
    .map((l) => ({ name: l.name, t: { kind: 'place', p: { n: l.name, t: 3, x: l.x as number, y: l.y as number } } as Target }));
  const seen = new Set(lm.map((l) => l.name));
  const extra = places.filter((p) => p.t === 3 && !seen.has(p.n)).map((p) => ({ name: p.n, t: { kind: 'place', p } as Target }));
  group('Landmarks', [...lm, ...extra].sort((a, b) => a.name.localeCompare(b.name)));
  group('Areas', places.filter((p) => p.t === 0).sort((a, b) => a.n.localeCompare(b.n)).map((p) => ({ name: p.n, t: { kind: 'place', p } as Target })));
  group('Neighbourhoods', places.filter((p) => p.t === 1).sort((a, b) => a.n.localeCompare(b.n)).map((p) => ({ name: p.n, t: { kind: 'place', p } as Target })));
  select.addEventListener('change', () => {
    const t = items[Number(select.value)];
    select.blur();
    select.value = '';
    if (t) onPick(t);
  });
}
