// The Debug drop-up's search (Kobina, 26 Dec 2026): what is typed finds a group by its title or by anything it holds.
// The groups are all shut at first and draw nothing while they are, so a search opens them, hides what does not match
// and shuts again those it opened once the field is empty.
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Icon } from '@sculptor/ui/icons';

/** the rows a group holds: a control, a line of figures, a switch */
const ROWS = '.section-content > *, .section-content .kinds > *, .section-content .debug-switches > *';

export function DebugSearch({ children }: { children: ReactNode }) {
  const [q, setQ] = useState('');
  const ref = useRef<HTMLDivElement>(null), opened = useRef(new Set<Element>());
  useEffect(() => {
    const body = ref.current, w = q.trim().toLowerCase();
    if (!body) return;
    const secs = [...body.querySelectorAll('.section')];
    const title = (s: Element) => s.querySelector<HTMLButtonElement>('button.section-title');
    if (!w) {
      for (const s of secs) {
        s.classList.remove('fr-miss');
        s.querySelectorAll('.fr-miss').forEach((r) => r.classList.remove('fr-miss'));
        if (opened.current.has(s) && title(s)?.getAttribute('aria-expanded') === 'true') title(s)!.click();
      }
      opened.current.clear();
      return;
    }
    for (const s of secs) if (title(s)?.getAttribute('aria-expanded') === 'false') { opened.current.add(s); title(s)!.click(); }
    // (after the groups just opened have drawn)
    const id = requestAnimationFrame(() => {
      for (const s of secs) {
        const all = (title(s)?.textContent ?? '').toLowerCase().includes(w);
        let any = all;
        for (const r of s.querySelectorAll(ROWS)) {
          const hit = all || (r.textContent ?? '').toLowerCase().includes(w);
          r.classList.toggle('fr-miss', !hit);
          any ||= hit;
        }
        s.classList.toggle('fr-miss', !any);
      }
    });
    return () => cancelAnimationFrame(id);
  }, [q]);
  return (
    <>
      <label className="fr-dbq"><Icon name="fr.search" size={13} />
        <input value={q} placeholder="Find an option" aria-label="Find a debug option" onChange={(e) => setQ(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Escape' && q) { e.stopPropagation(); setQ(''); } }} /></label>
      <div ref={ref} className="panel-body">{children}</div>
    </>
  );
}
