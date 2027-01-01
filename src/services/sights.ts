// The places the maps sign and Fly-to finds by their own kind, beside the fuel stations and workshops: the railway's stops, the airport and the mall (Kobina, 1 Jan 2027: "add
// the train stations airport and mall to the map and searchable names as well. some of these exist but with their original names so add the new names. as alias"). Each goes by
// its name in the city and is found by the one it had as well. No imports beyond the generated stops, so the search worker reads it cheaply.
import type { SavedRail } from '../rail/book';
import { TRAIN_STOPS } from './sights.gen';

export type SightKind = 'train' | 'airport' | 'mall';
export interface Sight { kind: SightKind; name: string; /** what it was called before, or is as well: told when one is found by it */ also: string[]; /** what else finds it, not told */ words: string[]; /** what is done there, on the map */ what: string; x: number; y: number; /** before its front door: east, north, and the way one faces it (clockwise from north, rad) */ door?: [number, number, number] }

const CITY: readonly Sight[] = [
  { kind: 'airport', name: 'Chale City International Airport', also: ['Kotoka International Airport', 'Accra International Airport'], words: ['airport', 'KIA'], what: 'Flights, Terminal 3', x: 5233.8, y: -894.2, door: [5150.8, -832, 1.968] },
  { kind: 'mall', name: 'Chale City Mall', also: ['Accra Mall'], words: ['mall', 'shopping mall'], what: 'Shops, food court, cinema', x: 5178.9, y: 1337.8, door: [5130.3, 1379.2, 2.249] },
];
/** what the city calls a place now, by the name it has on the map data */
const NOW: readonly [RegExp, string][] = [
  [/\bAccra Mall\b/g, 'Chale City Mall'], [/\b(?:Kotoka|Accra) International Airport\b/g, 'Chale City International Airport'], [/\bKotoka(?= Terminal)/g, 'Chale City International Airport'],
];
/** the buildings that go by the new name alone: the mall, the airport and its terminals. What is named after them (a roundabout, a bus stop) keeps its own and is found by both */
const SAME = /^(Accra Mall|(Kotoka|Accra) International Airport.*|Kotoka Terminal \d+)$/;
/** a place of the map data as the city has it: its name, and the others it is found by */
export function renamed(name: string, building: boolean): { name: string; also?: string[] } {
  const now = NOW.reduce((n, [was, is]) => n.replace(was, is), name); if (now === name) return { name };
  return building && SAME.test(name) ? { name: now, also: [name] } : { name, also: [now] };
}

/** a stop's name without what it is: "Community 1 Train Station" is Community 1 */
const bare = (n: string): string => n.replace(/\s*\b(railway|train|rail)?\s*(station|stop)$/i, '').trim() || n;
/** the railway's stops, as the editor left them (public/edits/world.json `rail`): its own added, the city's moved, renamed or taken away */
function trainStations(saved: SavedRail | null | undefined): Sight[] {
  const out: Sight[] = [], city = (saved?.city ?? {}) as Record<string, { hidden?: boolean; name?: string; at?: [number, number] }>;
  const add = (name: string, x: number, y: number, built: boolean): void => {
    // (two lines meet at one place under one name: it is one station)
    const n = bare(name); if (!n || out.some((o) => o.name === `${n} train station` && Math.hypot(o.x - x, o.y - y) < 400)) return;
    out.push({ kind: 'train', name: `${n} train station`, also: [], words: ['train station', 'railway station', `${n} railway station`], what: built ? 'Trains and tickets' : 'Trains stop here', x, y });
  };
  for (const t of saved?.things ?? []) if ((t.what === 'station' || t.what === 'stop') && t.at && !t.hidden) add(t.name || t.text || '', t.at[0], t.at[1], t.what === 'station');
  for (const s of TRAIN_STOPS) { const e = city[s.id]; if (!e?.hidden) add(e?.name || s.n, ...(e?.at ?? [s.x, s.y] as [number, number]), false); }
  return out;
}
/** them all */
export const sightsOf = (rail: SavedRail | null | undefined): Sight[] => [...trainStations(rail), ...CITY];
