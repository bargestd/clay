// The craft in the full game (the city's light and shadows, the sea as it is there), laid on the empty stretch between Labadi and Laboma
// without a word written anywhere: the page's placed assets are told of them, and forget them with the page. In tools/look/run.html:
//   const c = await import('/tools/look/craft.ts'); await c.lay(); window.job = c.shoot('craft-high').then((n) => (window.jobDone = n));
//   await c.beach('mixed')   a fishing beach in their place, as the editor's lays it out
// saved to docs/screens/look/<site> (git-ignored).
import type { AssetPlace } from '../../src/data/worldEdits';
import { place } from '../../src/render/placeWorker';
import { at, ground, shoot as save, toward, type View } from './ring';
/* eslint-disable @typescript-eslint/no-explicit-any */
const api = () => (window as any).__accra;
const NAMES = ['canoe-small#1', 'canoe#18', 'canoe#20', 'canoe-large#1', 'canoe-largest#0', 'fishing-boat', 'jetski#0', 'jetski#1', 'paddle#1', 'oar', 'fishing-rod', 'jetski#2', 'jetski#0~up'];
const WET = [0, 1, 3, 4, 5, 6, 12];
/** the game's camera is never lower than this over the ground (src/camera/freecam.ts), a metre more over the sea's waves: asked for lower, it would be
 *  lifted and look over the thing */
const EYE = 1.72;
/** round (x, y), `n` of them, `d` off and `h` over what is looked at */
const orbit = (id: string, x: number, y: number, z: number, d: number, h: number, n: number, fov?: number): View[] => Array.from({ length: n }, (_, k) => {
  const a = ((k + 0.5) / n) * 2 * Math.PI, px = x + d * Math.sin(a), py = y + d * Math.cos(a);
  return toward(`${id}_${k}`, px, py, Math.max(z + h, Math.max(0, ground(px, py)) + (ground(px, py) < 0 ? 2.7 : EYE)), x, y, z, fov);
});
/** how far apart they stand along the shore (m) */
const PITCH = 13;
export interface Laid { name: string; x: number; y: number; wet: boolean; size: number }
export const laid: Laid[] = [];
/** the sea's edge at x (from the sea in: from the land one stops at the lagoon behind the beach) */
export const edge = (x: number, to = -5040): number => { let y = to - 500; while (ground(x, y) <= 0.35 && y < to) y += 1; return y; };

/** each of them drawn up on the sand, and those that float at anchor off it */
export async function lay(x0 = 9400): Promise<Laid[]> {
  const list: AssetPlace[] = [];
  laid.length = 0;
  const put = (name: string, k: number, wet: boolean) => {
    // (the ones after the 21 m canoe clear of her)
    const x = x0 + (wet ? k * PITCH * 1.9 : k * PITCH + (k > 4 ? 8 : 0)), e = edge(x), n = Math.atan2(edge(x + 20) - edge(x - 20), 40), small = /paddle|oar|rod/.test(name);
    // (bows to the sea: a model's bow is at -x)
    const y = wet ? e - 70 : e + (small ? 16 : 20), size = small ? 1.5 : /jetski/.test(name) ? 2 : /small/.test(name) ? 4 : 10;
    list.push({ id: `look-${name}${wet ? '-w' : ''}`, asset: `accra/${name}`, x, y, dz: 0, turn: n + (small ? 0.3 : Math.PI / 2), scale: [1, 1, 1] } as AssetPlace);
    laid.push({ name: `${name.replace(/[#~]/g, '')}${wet ? '_w' : ''}`, x, y, wet, size });
  };
  NAMES.forEach((n, k) => put(n, k, false));
  WET.forEach((w, k) => put(NAMES[w], k, true));
  await (await api().assets()).set(list);
  return laid;
}
/** a fishing beach there */
export async function beach(fleet: 'mixed' | 'big' | 'small', x0 = 9380, long = 170): Promise<number> {
  const ring: [number, number][] = [[x0, edge(x0) + 45], [x0 + long, edge(x0 + long) + 45], [x0 + long, edge(x0 + long) - 110], [x0, edge(x0) - 110]];
  const rows = await place<AssetPlace[]>({ type: 'aquatic', rec: { id: 'look-fleet', name: '', ring, beached: 24, afloat: 9, boats: 2, fleet, smokers: 5, umbrellas: 3, seed: 7 } } as any);
  await (await api().assets()).set(rows);
  return rows.length;
}
export const views = (only?: RegExp): View[] => laid.filter((l) => !only || only.test(l.name)).flatMap((l) => {
  const g = l.wet ? 0 : ground(l.x, l.y), d = l.size * 1.15 + 1.2;
  return [...orbit(l.name, l.x, l.y, g + Math.min(1, l.size * 0.12), d, Math.max(0.9, l.size * 0.22), 4),
    toward(`${l.name}_up`, l.x + d * 0.35, l.y - d * 0.35, g + d * 0.95, l.x, l.y, g + 0.3)];
});
/** as near as the player's camera is, two to five metres off, round each (her own side first): what goes to corners goes there first */
export const near = (only = /jetski|fishing-boat|canoe/): View[] => laid.filter((l) => only.test(l.name)).flatMap((l) => {
  const g = l.wet ? 0 : ground(l.x, l.y), n = Math.atan2(edge(l.x + 20) - edge(l.x - 20), 40), sea = -Math.PI / 2 + n, f = [Math.cos(sea), Math.sin(sea)], r = [f[1], -f[0]], half = l.size / 2;
  // (f: over her bow, r: over her right; a spot `a` ahead of her middle and `b` to her right, looked at from `d` off)
  const from = (id: string, a: number, b: number, up: number, ta: number, tb: number, tz: number): View => toward(`${l.name}_${id}`, l.x + f[0] * a + r[0] * b, l.y + f[1] * a + r[1] * b, Math.max(g + up, l.wet ? 2.7 : EYE), l.x + f[0] * ta + r[0] * tb, l.y + f[1] * ta + r[1] * tb, g + tz);
  if (/jetski/.test(l.name)) return [from('n_bow', 3.4, 1.6, 1.75, 1.1, 0.1, 0.5), from('n_left', 0.4, -2.6, 1.75, 0.3, 0, 0.55), from('n_bars', -0.7, 1.0, 1.95, 0.5, 0, 0.95), from('n_stern', -3.1, -1.4, 1.75, -1.2, 0, 0.45), from('n_back', -3.8, 0, 2.2, 0.4, 0, 0.6)];
  if (/boat/.test(l.name)) return [from('n_rail', 0.6, 4.2, 2.9, 1.2, 1.4, 1.5), from('n_bow', 7.0, 2.4, 2.4, 3.2, 0.2, 1.8), from('n_ring', -2.2, 4.0, 2.5, -1.8, 1.6, 1.5), from('n_deck', -3.6, 0.5, 4.0, 0.2, 0, 1.2), from('n_house', -0.9, 0.5, 2.9, 1.6, 0, 2.2), from('n_stern', -7.6, -1.6, 2.5, -4.1, 0, 1.4), from('n_low', -1, -3.6, 1.75, 1.6, -1.2, 1.2)];
  return [from('n_side', half * 0.3, -3.4, 2, half * 0.5, -0.7, 0.7), from('n_in', -half * 0.4, 1.2, 2.6, half * 0.4, 0, 0.6), from('n_bow', half + 2.5, 1.6, 2, half - 1, 0, 1), from('n_stern', -half - 2.6, -1.4, 2.1, -half + 1, 0, 0.9)];
});
/** her foot on the sand, edge on: from 16 m off along the shore, both ways, and from the sea's side, as low as the camera goes, through a long lens */
export const foot = (only = /jetski|fishing-boat|canoe/): View[] => laid.filter((l) => !l.wet && only.test(l.name)).flatMap((l) => {
  const g = ground(l.x, l.y), fov = 3.2 + l.size * 2.6;
  return [[16, 0], [-16, 0], [4, -16]].map(([a, b], k) => toward(`${l.name}_foot${k}`, l.x + a, l.y + b, Math.max(ground(l.x + a, l.y + b) + EYE, g + 0.6), l.x, l.y, g + 0.35, fov));
});
export const wide = (x0 = 9400): View[] => { const xm = x0 + 65, e = edge(xm); return [at('w_top', xm, e, 130, 0, -89.9), toward('w_land', xm, e + 75, ground(xm, e + 75) + 9, xm, e, 0), toward('w_sea', xm, e - 150, 8, xm, e, 2),
  toward('w_west', x0 - 50, e + 14, 4, xm, e + 5, 1), toward('w_east', x0 + 190, e + 14, 4, xm, e + 5, 1), toward('w_far', xm, e - 420, 45, xm, e, 0)]; };
/** the hire quads at Labadi, near by from every side (public/data/v1/beach-rides.json) */
export const quads = (): View[] => { const x = 8972, y = -5270.5, g = ground(x, y);
  return [...orbit('q', x, y, g + 0.55, 2.6, 0.9, 8, 44), ...orbit('qnear', x, y, g + 0.8, 1.5, 0.5, 4, 40), toward('q_up', x + 0.5, y - 0.7, g + 2.9, x, y, g + 0.5),
    ...orbit('qmid', x, y, g + 0.6, 26, 17, 3, 7), ...orbit('qfar', x, y, g + 0.6, 64, 40, 3, 3)]; };
export const shoot = (site: string, v: View[]): Promise<number> => save({ name: site, x: 0, y: 0, z: 0, r: 1 }, v, { settle: 900 }).then((r: any) => (Array.isArray(r) ? r.length : r));
