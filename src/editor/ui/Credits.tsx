// The data credits: a modal from the Debug drop-up's Copyright link (Kobina, 15 Oct 2026: they were a drop-up whose
// button kept the short form on the status bar). The licences ask for them to be shown where the map is used
// (OpenStreetMap's ODbL, Google Open Buildings' and ESA WorldCover's CC BY, Copernicus); ATTRIBUTION.md has the full
// list.
import { useEffect } from 'react';
import { Icon } from '@sculptor/ui/icons';
import { host } from '../host';
import { useTools } from '../tools';
import { useHoldGame } from '../hold';

/** models and textures under CC BY used in the game (ATTRIBUTION.md: what of each, and where) */
const MODELS = [
  '"Low Poly Male" by Loves_Art and "Low Poly Female" by Donte_Loves_Art (sketchfab.com, CC BY 4.0): street people, re-posed, dressed and styled',
  '"Generic passenger car pack" and "Generic civil service vehicles pack" by Comrade1280, "Low Poly Vehicle Mini Pack 7" by Vladek, "Ural Truck Diorama Low Poly" by thcyrax (sketchfab.com, CC BY 4.0): street vehicles, recoloured and scaled',
  '"Quad Bike 3d" by Tech developers (sketchfab.com, CC BY 4.0): the beaches\' quad bikes, recoloured and scaled, with lower levels of detail',
  '"Coconut Palm" by evolveduk, "kelapa ijo (green coconut)" by RWA and "Realistic HD Royal palm (19/25)" by PlantCatalog (sketchfab.com, CC BY 4.0): the palms\' fronds, leaf bases, crownshaft, nuts and barks, taken from the models onto our own generated palms',
  '"Mango Tree" by stealth86 (sketchfab.com, CC BY 4.0): the mango trees\' leaves, keyed and laid out as twigs',
  '"Man hit by car" by avakas and "angry: what" by AmeAngelofSin and "Minibus SFX - start, idle drive, stop, engine off" by Aldergrove_Studios (freesound.org, CC BY 4.0): a person struck, a woman\'s shout, a trotro\'s engine',
];

export default function Credits() {
  const lines = host().manifest.attribution;
  return (
    <div className="credits">
      {lines.map((l) => <p key={l}>{l}</p>)}
      {MODELS.map((l) => <p key={l}>{l}</p>)}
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
    <div className="bmod-back clay" onPointerDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="bmod credits-mod" role="dialog" aria-label="Copyright and map data">
        <header className="bmod-head">
          <Icon name="credits" size={15} />
          <b>Copyright and map data</b>
          <span className="bmod-sub">what the city is made from, and the licences it is shown under</span>
          <button type="button" className="bmod-x" title="Close (Esc)" onClick={close}><Icon name="close" size={14} /></button>
        </header>
        <Credits />
      </div>
    </div>
  );
}
