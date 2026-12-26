// The data credits: a modal from the Debug drop-up's Copyright link (Kobina, 15 Oct 2026: they were a drop-up whose
// button kept the short form on the status bar). The licences ask for them to be shown where the map is used
// (OpenStreetMap's ODbL, Google Open Buildings' and ESA WorldCover's CC BY, Copernicus); ATTRIBUTION.md has the full
// list.
import { useEffect } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { host } from '../host';
import { useTools } from '../tools';
import { useHoldGame } from '../hold';
import models from '../../credits/models.json';

interface Row { title: string; by: string; licence: string; use: string; url?: string }
/** everything from outside, one list: src/credits/models.json (ATTRIBUTION.md: what of each, and where). The game that
 *  ships has no editor: its page of the same list is public/credits.html (tools/credits.mjs), opened from the big map */
const MODELS = models as { group: string; rows: Row[] }[];

export default function Credits() {
  const lines = host().manifest.attribution;
  return (
    <div className="credits">
      {lines.map((l) => <p key={l}>{l}</p>)}
      {MODELS.map((g) => (
        <section key={g.group}>
          <h4>{g.group}</h4>
          {g.rows.map((r) => (
            <p key={r.title + r.use}>
              {r.url ? <a href={r.url} target="_blank" rel="noreferrer">{r.title}</a> : r.title}
              {' '}by {r.by} ({r.licence === 'unknown' ? 'licence unknown' : r.licence}): {r.use}
            </p>
          ))}
        </section>
      ))}
      <p>
        OpenStreetMap data is available under the Open Database Licence:{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">openstreetmap.org/copyright</a>.
        The map packs are a derivative database offered under the same licence.
      </p>
    </div>
  );
}

/** the credits over the page (useTools().creditsOpen) */
export function CreditsModal() {
  const open = useTools((s) => s.creditsOpen);
  const close = () => useTools.getState().set({ creditsOpen: false });
  // (the game held still under it: src/editor/hold.ts)
  useHoldGame('credits', open);
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    document.addEventListener('keydown', k, true);
    return () => document.removeEventListener('keydown', k, true);
  }, [open]);
  if (!open) return null;
  return (
    <div className="fr-veil clay" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="fr-mod fr-credits" role="dialog" aria-modal="true" aria-label="Copyright and map data">
        <header>
          <h2>Copyright and map data</h2>
          <button type="button" className="fr-ib" title="Close (Esc)" aria-label="Close" onClick={close}><Icon name="x" /></button>
        </header>
        <Credits />
      </div>
    </div>
  );
}
