// A sculpt layer's Properties (its module: src/editor/modules/sculpt.tsx).
import type { EntityBase } from '@sculptor/core/types';
import { group, note, row, section, type Items } from '../ui/panel/items';
import { NAMES, tilesOf } from '../modules/sculpt';

/** a layer's pane: its brush, its strokes, where it is and how far it moves the ground */
export function sculptPanel(e: EntityBase): Items {
  const t = tilesOf(e), keys = Object.keys(t);
  let peak = 0;
  for (const k of keys) for (const v of t[k]) if (Math.abs(v) > Math.abs(peak)) peak = v;
  return [group(e.name, [
    section('Sculpt layer', [
      row('Brush', NAMES[String(e.data.tool)] ?? String(e.data.tool)),
      row('Strokes', String(e.data.strokes ?? 1)),
      row('Blocks', keys.length ? keys.join(' · ') : 'none'),
      row('Peak', `${peak.toFixed(2)} m`),
      note('Its eye leaves it out of the ground (and the buildings and roads on it are made again); Delete removes it. Strokes of one brush within two seconds of each other join one layer.'),
    ]),
  ], { tone: 'selection', key: 'layer' })];
}
