// A fuel station as wasm/accra-fuel reads it: one flat run of numbers, the same for what is drawn on every preset, what is solid, and where its pumps are.
// No loop over the city here: the stations handed in are a chunk's, or those near the camera.
import { COMPANIES } from './atlas';
import { seedOf } from './seed';
import { SHOP_KINDS, WITHOUT, type StationRow } from './types';

/** how worn a station is, 0 new to 1 long neglected: what its row says, else by its number, most of them lived in */
export const wearOf = (s: StationRow): number => s.w ?? 0.22 + 0.5 * ((seedOf(s.id) >>> 8) & 1023) / 1023;
/** BoilMax's islands stand across the canopy, the cars between them; every other company's along it */
export const isAcross = (s: StationRow): boolean => s.a ?? s.b === 'boilmax';
export const isArch = (s: StationRow): boolean => (s.f ?? (s.b === 'boilmax' ? 'arch' : 'flat')) === 'arch';

/** the stations' rows one after another (wasm/accra-fuel/src/station.rs `read` has the order) */
export function stationRows(list: readonly StationRow[]): Float64Array {
  const out: number[] = [];
  for (const s of list) {
    const k = s.s, t = s.t, e = s.e ?? [];
    out.push(s.x, s.y, s.h, s.L, s.D, s.H, Math.max(0, COMPANIES.indexOf(s.b)), isArch(s) ? 1 : 0, s.i?.[0] ?? 1, s.i?.[1] ?? 1, s.p ?? 0, isAcross(s) ? 1 : 0, seedOf(s.id), wearOf(s),
      k ? SHOP_KINDS.indexOf(k[0]) + 1 : 0, k?.[1] ?? 0, k?.[2] ?? 0, k?.[3] ?? 0, k?.[4] ?? 0, k?.[5] ?? 0,
      t ? t[0] : NaN, t?.[1] ?? 0, t?.[2] ?? 0, t?.[3] ?? 0, (s.no ?? []).reduce((a, w) => a | WITHOUT[w], 0), e.length, ...e.flat());
  }
  return Float64Array.from(out);
}
