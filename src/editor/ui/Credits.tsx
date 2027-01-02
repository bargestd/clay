// Whose the engine is, and what it is built with: a modal from the Debug drop-up's Copyright link. The same for every project, so it names
// nothing of a game's (Kobina, 2 Jan 2027: "the engine is not the game. only the Accra game uses map data"): the city's map, models and
// sounds are credited in the game itself, its pause menu's Credits panel (src/game/screens/credits.screen.json).
import { useEffect } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { useTools } from '../tools';
import { useHoldGame } from '../hold';
import built from '../../credits/engine.json';

export default function Credits() {
  return (
    <div className="credits">
      <p>Clay is copyright © 2026 Kobina Koomson, under the MIT licence.</p>
      <p>Models, pictures and sounds that come with Clay, and what a project brings in, keep their own licences.</p>
      {built.map((g) => (
        <section key={g.group}>
          <h4>{g.group}</h4>
          {g.rows.map((r) => <p key={r.title}><a href={r.url} target="_blank" rel="noreferrer">{r.title}</a> by {r.by} ({r.licence})</p>)}
        </section>
      ))}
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
      <div className="fr-mod fr-credits" role="dialog" aria-modal="true" aria-label="Copyright">
        <header>
          <h2>Copyright</h2>
          <button type="button" className="fr-ib" title="Close (Esc)" aria-label="Close" onClick={close}><Icon name="x" /></button>
        </header>
        <Credits />
      </div>
    </div>
  );
}
