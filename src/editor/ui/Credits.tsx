// The data credits, in the status bar's drop-up (they were a panel over the foot of the view). The licences ask for
// them to be shown where the map is used (OpenStreetMap's ODbL, Google Open Buildings' and ESA WorldCover's CC BY,
// Copernicus): the drop-up's button keeps the short form on screen, this is the long one. ATTRIBUTION.md has the
// full list.
import { host } from '../host';

export default function Credits() {
  const lines = host().manifest.attribution;
  return (
    <div className="credits">
      {lines.map((l) => <p key={l}>{l}</p>)}
      <p>
        OpenStreetMap data is available under the Open Database Licence:{' '}
        <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">openstreetmap.org/copyright</a>.
        The map packs are a derivative database offered under the same licence.
      </p>
    </div>
  );
}
