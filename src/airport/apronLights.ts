// The apron's floodlights in the city: the eight masts of playground/airport.html (wasm/accra-airport masts.rs, one table for both), the game's own `pitch_mast` head at 18 m, lit by night.
// Cost, by preset (docs/worklog/airport-session.md): Ultra two heads a mast (+0.5 ms), High and Medium one of 70 m, Low none (it has no lamps).
import { KINDS, LightBook, type LightDoc } from '../render/lights/doc';
import { Flight } from '../wasm/flight/accra_flight.js';

const UP = 18;
export interface MastAt { x: number; y: number; faces: number; ground: number }
/** where they stand, `inCity` taking the airport's own plan to the city's, its +y facing `turned` there (degrees from north) */
export function mastsAt(inCity: (x: number, y: number) => [number, number], turned: number, ground: (x: number, y: number) => number): MastAt[] {
  const m = Flight.masts(); return Array.from({ length: m.length / 3 }, (_, i) => { const [x, y] = inCity(m[i * 3], m[i * 3 + 1]); return { x, y, faces: (((m[i * 3 + 2] + turned) % 360) + 360) % 360, ground: ground(x, y) }; });
}
/** `most`: how many lights the preset keeps (Quality.lights); null: no lamps there */
export function apronLights(at: MastAt[], most: number): Float32Array | null {
  if (most <= 0) return null; const heads = most > 96 ? [34, 16] : [26], reach = (k: number): number => (most > 96 ? (k ? 80 : 60) : 70);
  const book = new LightBook({ surface: () => null, measure: () => ({ lux: 0, from: [] }), changed: () => {}, ground: () => null });
  const w = book.place(at.flatMap((a, i) => heads.map((down_deg, k): Partial<LightDoc> => ({ ...KINDS.pitch_mast.set, kind: 'pitch_mast', id: `apron-${i}-${k}`, name: `Apron mast ${i + 1}`, at_m: [a.x, a.y, a.ground + UP + k * 1.2], bearing_deg: a.faces, down_deg, mount_m: UP + k * 1.2, lit: 'night', reach_m: reach(k) }))));
  if (w.refused.length) console.error('the apron’s masts', w.refused[0]); return new Float32Array(book.defs());
}
