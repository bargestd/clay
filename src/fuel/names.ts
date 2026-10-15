// What a fuel station is called in Fly-to and the editor (Kobina, 15 Oct 2026: "use the brand name and add the area,
// like `Goil filling station Tabora`"): the brand, "filling station", and the area it stands in. The area is the place
// its own name says where that name is a place ("Dansoman Goil": Dansoman), else the nearest neighbourhood of
// places.json; an own name that is not a place stays at the end in brackets, so it can still be searched ("Goil
// filling station Achimota (Tantra Goil)"). A station of no brand of ours takes its name as its brand ("Hak Oil
// filling station Kasoa"). No imports beyond the row's type, so the search worker reads it cheaply.
import type { StationRow } from './types';

/** the brands as they write themselves (src/fuel/brands.ts keys): the editor's brand list */
export const BRAND_LABEL: Record<string, string> = {
  goil: 'GOIL', total: 'TotalEnergies', shell: 'Shell', star: 'Star Oil', puma: 'Puma', allied: 'Allied', engen: 'Engen',
  frimps: 'Frimps', petrosol: 'Petrosol', goodness: 'Goodness', topoil: 'Top Oil', pacific: 'Pacific', glory: 'Glory Oil',
  fraga: 'Fraga Oil', zen: 'Zen', gulf: 'Gulf', unionoil: 'Union Oil', lucky: 'Lucky Oil', benab: 'Benab', compass: 'Compass',
  agapet: 'Agapet', infin: 'Infin', maxxon: 'Maxxon', nasona: 'Nasona',
};
/** the brands as Accra says them, in a station's name */
const SAID: Record<string, string> = { ...BRAND_LABEL, goil: 'Goil', total: 'Total' };

/** a place of places.json: name, local metres, type (0 area, 1 and 2 neighbourhood, 3 landmark) */
export interface PlacePt { n: string; x: number; y: number; t: number }

/** words that say only what it is ("Goil Filling Station", "Shell Service Station" name the brand and nothing else) */
const GENERIC = /\b(fuel|filling|service|gas|petrol|oil|energies|energy|station|stn|ltd|limited|company|co|ghana|gh)\b/gi;
/** a station word and what follows it at the end of a name ("Papa Lezo Gas station" -> "Papa Lezo") */
const TAIL = /[\s,\-–]*\b((fuel|filling|gas|petrol|service)\s+)?(station|stn)\b.*$/i;

/** what a station's name says besides its brand and what it is, in its own letters ("Tantra Goil" -> "Tantra") */
function ownPart(s: Pick<StationRow, 'b' | 'n'>): string {
  let n = s.n?.trim() ?? '';
  for (const b of [BRAND_LABEL[s.b], SAID[s.b], s.b]) if (b) n = n.replace(new RegExp(`\\b${b}\\b`, 'gi'), ' ');
  return n.replace(GENERIC, ' ').replace(/[^\p{L}\p{N}' ]+/gu, ' ').replace(/\s+/g, ' ').trim();
}

/** the area a point is in, as Accra names it: the nearest suburb (places.json type 0: Tabora, Abeka, Lapaz) within
 *  1.5 km, else the nearest smaller place (a village, a hamlet) within 1.5 km, else a suburb within 3 km, else (out at
 *  the city's edges) the nearest of any within 10 km */
export function areaAt(x: number, y: number, places: PlacePt[]): string | null {
  const nearest = (ok: (t: number) => boolean, r: number): string | null => {
    let best: string | null = null, bd = r;
    for (const p of places) if (ok(p.t)) { const d = Math.hypot(p.x - x, p.y - y); if (d < bd) { bd = d; best = p.n; } }
    return best;
  };
  return nearest((t) => t === 0, 1500) ?? nearest((t) => t === 1 || t === 2, 1500) ?? nearest((t) => t === 0, 3000)
    ?? nearest((t) => t <= 2, 10000);
}

/** a station's name: "Goil filling station Tabora" (`places`: none yet, the area is left out) */
export function stationName(s: Pick<StationRow, 'b' | 'n' | 'x' | 'y'>, places: PlacePt[] = []): string {
  const said = SAID[s.b];
  // a station of no brand of ours: its name, without its station words, is its brand
  const brand = said ?? (s.n ? s.n.replace(TAIL, '').trim() : '');
  const own = said ? ownPart(s) : '';
  const lc = own.toLowerCase();
  const named = own ? places.find((p) => p.t <= 2 && p.n.toLowerCase() === lc)?.n ?? null : null;
  const area = named ?? (places.length ? areaAt(s.x, s.y, places) : null);
  let out = `${brand ? `${brand} filling station` : 'Filling station'}${area ? ` ${area}` : ''}`;
  if (own && !named && !(area && area.toLowerCase().includes(lc))) out += ` (${s.n})`;
  return out;
}
