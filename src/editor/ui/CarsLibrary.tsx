// The Assets panel's Cars section (Kobina, 21 Oct 2026: "add a section to the assets panel where we can view cars"):
// every car of public/data/v1/cars/cars.json by its role in traffic, each with its picture, size, triangles at each
// level of detail, licence (marked when it is not CC BY), author and source page. Its picture or View sets it down
// where the view looks and flies the camera to it; Levels sets its three levels side by side; a picture dragged into
// the view sets it down there. The cars and their placing: src/editor/carLibrary.ts. Mounted only while the section is
// open (cars.json is read then; the pictures are plain images, loaded as they scroll into view).
import { useMemo, type DragEvent } from 'react';
import { useEditor } from '@sculptor/state/store';
import { Note } from './props';
import { ROLES, authorOf, carsBlocked, carsRoot, licenceOf, loadCars, placeCar, placeCarLevels, roleName, useCars, LEVEL_NAMES, type Car } from '../carLibrary';
import { parseCar } from '../../render/placedAssets';
import './carsLibrary.css';

const tris = (n: number): string => (n >= 10000 ? `${Math.round(n / 1000)}k` : n >= 1000 ? `${(n / 1000).toFixed(1)}k` : String(n));

function CarCard({ c, on, off }: { c: Car; on: boolean; off: string }) {
  const lic = licenceOf(c), by = authorOf(c);
  const view = () => placeCar(c.id);
  const levels = () => placeCarLevels(c.id);
  const [l, w, h] = c.size;
  const what = `${c.title}: ${c.make} ${roleName(c.role)}, ${l} × ${w} × ${h} m${c.warnings.length ? `\n⚠ ${c.warnings.join('\n⚠ ')}` : ''}\nfrom ${c.credits.from}`;
  return (
    <div className={`car-card ${on ? 'on' : ''}`} draggable={!off} title={off || undefined}
      onDragStart={(e: DragEvent) => { e.dataTransfer.setData('text/plain', `car:${c.id}`); e.dataTransfer.effectAllowed = 'copy'; }}>
      <button type="button" className="car-thumb" disabled={!!off} onClick={view}
        title={off || `${what}\n\nClick to view it: set down where the view looks, and the camera flies to it. Or drag it into the view.`}>
        <img src={`${carsRoot()}${c.thumb}`} alt="" loading="lazy" draggable={false} width={320} height={200} />
        {!lic.ok && <span className="car-flag" title={lic.full}>not CC</span>}
      </button>
      <div className="car-info">
        <div className="car-title" title={what}>{c.title}{c.warnings.length > 0 && <span className="car-warn" title={c.warnings.join('\n')}> ⚠</span>}</div>
        <div className="car-line" title="Length × width × height, metres">{l.toFixed(2)} × {w.toFixed(2)} × {h.toFixed(2)} m</div>
        <div className="car-line" title={c.levels.map((x, k) => `${LEVEL_NAMES[k] ?? `LOD ${k}`}: ${x.triangles.toLocaleString()} triangles, ${(x.bytes / 1024).toFixed(0)} KB`).join('\n')}>
          {c.levels.map((x) => tris(x.triangles)).join(' · ')} triangles
        </div>
        <div className="car-line car-credit">
          <span className={`car-lic ${lic.ok ? 'ok' : 'warn'}`} title={lic.full}>{lic.short}</span>
          {by.name && (by.url
            ? <a href={by.url} target="_blank" rel="noopener noreferrer" title={`${by.name}'s page`}>{by.name}</a>
            : <span className="car-by" title={by.name}>{by.name}</span>)}
        </div>
        <div className="car-acts">
          <button type="button" className="car-btn" disabled={!!off} onClick={view} title="Set it down where the view looks, and fly to it">View</button>
          <button type="button" className="car-btn" disabled={!!off} onClick={levels} title={`Its ${c.levels.length} levels of detail side by side, full at the left`}>Levels</button>
          {c.credits.source
            ? <a className="car-src" href={c.credits.source} target="_blank" rel="noopener noreferrer" title={c.credits.source}>Source ↗</a>
            : <span className="car-src car-src-none" title={`No source page recorded; from ${c.credits.from}`}>no source</span>}
        </div>
      </div>
    </div>
  );
}

/** the cars, by role */
export function CarsLibrary() {
  const { cars, failed } = useCars(true);
  // (the cars selected now: their cards are marked)
  const picked = useEditor((s) => s.selectedIds.map((id) => parseCar(String(s.entities[id]?.data.assetId ?? ''))?.car ?? '').filter(Boolean).join('|'));
  const groups = useMemo(() => {
    if (!cars) return [];
    const known = new Set(ROLES.map((r) => r.role));
    const out = ROLES.map((r) => ({ title: r.title, list: cars.filter((c) => c.role === r.role) }));
    const rest = cars.filter((c) => !known.has(c.role));
    if (rest.length) out.push({ title: 'Others', list: rest });
    return out.filter((g) => g.list.length).map((g) => ({ ...g, list: [...g.list].sort((a, b) => a.title.localeCompare(b.title)) }));
  }, [cars]);
  if (failed) {
    return (
      <>
        <Note>No cars: {carsRoot()}cars.json could not be read ({failed}). tools/models/publish.py writes it.</Note>
        <button type="button" className="car-btn" onClick={() => void loadCars()}>Try again</button>
      </>
    );
  }
  if (!cars) return <Note>Reading the cars…</Note>;
  const off = carsBlocked(), sel = new Set(picked.split('|'));
  const notCc = cars.filter((c) => !c.cc).length;
  return (
    <div className="cars">
      {groups.map((g) => (
        <div key={g.title} className="car-group">
          <h4 className="car-role">{g.title}<span>{g.list.length}</span></h4>
          <div className="car-cards">{g.list.map((c) => <CarCard key={c.id} c={c} on={sel.has(c.id)} off={off} />)}</div>
        </div>
      ))}
      <Note>{cars.length} cars{notCc ? `, ${notCc} not CC BY (check before shipping)` : ''}. View sets one down where you look and flies to it; Levels sets its levels of detail side by side; a placed car switches level in its Properties.</Note>
    </div>
  );
}
