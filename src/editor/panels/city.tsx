// The City group's and its rows' Properties (their module: src/editor/modules/cityLayers.tsx): what each part of the
// city is, and what of it is loaded round the camera now.
import { useEffect, useState } from 'react';
import type { EntityBase } from '@sculptor/core/types';
import { host } from '../host';
import { group, row, section, type Items } from '../ui/panel/items';
import { CITY_GROUP, CITY_ROWS } from '../modules/cityLayers';
import type { CityLayerStats } from '../../stream/cityLayers';

const k = (n: number) => (n >= 1e6 ? `${(n / 1e6).toFixed(2)} M` : n >= 1e4 ? `${Math.round(n / 1e3)} k` : n.toLocaleString());

/** a layer's numbers in a line (the City group's list) */
function line(st: CityLayerStats, things?: string): string {
  const parts = [st.chunks > 0 && `${st.chunks} chunks`, st.tris > 0 && `${k(st.tris)} triangles`, things && st.items > 0 && `${k(st.items)} ${things.toLowerCase()}`,
    st.props > 0 && `${k(st.props)} props`].filter(Boolean);
  return `${st.shown ? '' : 'hidden · '}${parts.join(', ') || 'none loaded here'}`;
}

export function cityPanel(e: EntityBase): Items {
  // (what is loaded changes as the camera moves: read again each second)
  const [, tick] = useState(0);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);
  const h = host();
  if (e.id === CITY_GROUP) {
    return [group(e.name, [
      section('Loaded now', CITY_ROWS.map((r) => row(r.name, line(h.cityLayerStats(r.layer), r.things), { key: r.id }))),
    ], { tone: 'selection', key: 'city' })];
  }
  const r = CITY_ROWS.find((x) => x.id === e.id);
  if (!r) return [];
  const st = h.cityLayerStats(r.layer);
  return [group(e.name, [
    section('City layer', [
      row('What', r.what),
      row('In the view', st.shown ? 'shown' : 'hidden while editing'),
      st.chunks > 0 && row('Chunks loaded', st.chunks),
      st.tris > 0 && row('Triangles', k(st.tris)),
      r.things && row(r.things, k(st.items)),
      st.props > 0 && row('Props', k(st.props)),
      st.mb > 0 && row('Geometry', `${st.mb.toFixed(1)} MB`),
    ]),
  ], { tone: 'selection', key: 'city' })];
}
