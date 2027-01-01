// The twelve companies as they write themselves, and what a station is called in Fly-to, on the map and in the editor (Kobina, 15 Oct 2026: "use the brand name and add
// the area"; 1 Jan 2027: every company one of the city's own): the company, "filling station", and the part of the city it is in, which its row says. No imports beyond
// types, so the search worker reads it cheaply.
import type { Company } from './atlas';
import type { StationRow } from './types';

/** each company: its name, and the line under it */
export const COMPANY: Record<Company, { name: string; line: string }> = {
  boilmax: { name: 'BoilMax', line: 'More Power. More Miles.' }, subtotal: { name: 'Subtotal', line: 'Taxes not included' }, snail: { name: 'Snail', line: 'You will get there' },
  onestar: { name: 'One Star', line: 'Rated by our customers' }, bushcat: { name: 'Bush Cat', line: 'Nine lives per tank' }, allegedly: { name: 'Allegedly', line: 'Clean fuel, allegedly' },
  skimps: { name: 'Skimps', line: 'Almost a full litre' }, petrosorry: { name: 'Petrosorry', line: 'Come back tomorrow' }, gulp: { name: 'Gulp', line: 'For thirsty cars' },
  zzzen: { name: 'Zzzen', line: 'Attendant is sleeping' }, topup: { name: 'Top Up', line: "Ten cedis' worth" }, goodluck: { name: 'Good Luck', line: 'You will need it' },
};

/** a station's name: "BoilMax filling station Tabora" */
export function stationName(s: Pick<StationRow, 'b' | 'n'>): string { return named(COMPANY[s.b]?.name ?? '', 'filling', s.n ?? ''); }
const named = (company: string, kind: string, area: string): string => [company, kind, 'station', area].filter(Boolean).join(' ');

/** what people call one: "filling" is how Ghana says it */
const KINDS = ['filling', 'fuel', 'petrol', 'gas'];
/** what else finds it in Fly-to (src/search): its company, its area or nothing and any of KINDS ("Tabora fuel station"), so that the nearest of them come first; and its name with the other words for it */
export function stationWords(s: Pick<StationRow, 'b' | 'n'>): string[] {
  const c = COMPANY[s.b]?.name ?? '', area = s.n ?? '', out = c ? [c] : [];
  for (const k of KINDS) { out.push(named('', k, ''), named(area, k, '')); if (c) out.push(named(c, k, '')); if (c && k !== 'filling') out.push(named(c, k, area)); }
  return out;
}
