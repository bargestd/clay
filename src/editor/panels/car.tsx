// A placed car's section of its Properties (a placed asset's pane: src/editor/panels/asset.tsx): its level of detail,
// switched here, and what it is (the cars: src/editor/carLibrary.ts; the Assets panel's Cars section places them).
import type { EntityBase } from '@sculptor/core/types';
import { row, section, select, type Item } from '../ui/panel/items';
import { LEVEL_NAMES, authorOf, carOf, licenceOf, roleName, setCarLevel, useCars } from '../carLibrary';
import '../ui/carsLibrary.css';

/** the Car section for a placed car (false for anything else); a hook (it reads cars.json when a car is selected), so
 *  called at the top of the pane */
export function useCarSection(e: EntityBase): Item | false {
  const p = carOf(String(e.data.assetId ?? ''));
  useCars(p !== null);
  if (!p) return false;
  const c = p.c, n = c?.levels.length ?? 3;
  const levels = Array.from({ length: n }, (_, k) => ({
    value: String(k), label: `${LEVEL_NAMES[k] ?? `LOD ${k}`}${c ? `: ${c.levels[k].triangles.toLocaleString()} triangles` : ''}`,
  }));
  const lic = c ? licenceOf(c) : null, by = c ? authorOf(c) : null;
  return section('Car', [
    select('Level of detail', String(p.level), levels, (v) => setCarLevel(e, Number(v)),
      { hint: 'Which of its models is drawn: the full one, or the lower levels traffic draws farther off' }),
    c && row('Size', `${c.size[0]} × ${c.size[1]} × ${c.size[2]} m`),
    c && row('In traffic', `${c.make} ${roleName(c.role)}`),
    lic && row('Licence', <span className={`car-lic ${lic.ok ? 'ok' : 'warn'}`} title={lic.full}>{lic.short}</span>),
    by?.name && row('Author', by.url ? <a className="car-link" href={by.url} target="_blank" rel="noopener noreferrer">{by.name}</a> : by.name),
    c?.credits.source && row('Source', <a className="car-link" href={c.credits.source} target="_blank" rel="noopener noreferrer" title={c.credits.source}>its page ↗</a>),
  ], { key: 'car', hint: c ? `${c.title}, from ${c.credits.from}` : undefined });
}
