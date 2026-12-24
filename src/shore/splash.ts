// The Splash point (Kobina, 23 Dec 2026: things here are to be made, edited and deleted): a place where water is thrown up,
// spray off a rock or a blowhole, over and over or with the surf (world.json `splashPoints`; drawn by
// src/render/shore/splash.ts, timed by wasm/accra-shore splash.rs).
import type { SPt } from './settings';

export interface SplashPointRec {
  id: string; name: string; hidden?: boolean;
  /** where (local m), and how far over the ground or the sea's mean level, whichever is higher (m) */
  p: SPt; lift: number;
  /** how high it throws (m), and how long between two (s), on the average */
  high: number; every: number;
  /** goes as the surf runs up to it, at least `every` apart; else on its own time */
  surf: boolean;
}
export const SPLASH_POINT: Omit<SplashPointRec, 'id' | 'p' | 'name'> = { lift: 0, high: 2, every: 6, surf: false };
export const SPLASH_RANGE = { lift: [0, 10], high: [0.2, 12], every: [0.5, 60] } as const;
const num = (v: unknown, d: number, [lo, hi]: readonly [number, number]): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : d);
export function splashOf(r: SplashPointRec): SplashPointRec {
  return { ...r, name: r.name || 'Splash point', p: [r.p[0], r.p[1]], lift: num(r.lift, 0, SPLASH_RANGE.lift), high: num(r.high, 2, SPLASH_RANGE.high), every: num(r.every, 6, SPLASH_RANGE.every), surf: r.surf === true };
}
/** what the shore's worker takes: x, y, z (three's), how high, how often, 1 with the surf */
export const splashSet = (l: readonly SplashPointRec[], height: (x: number, y: number) => number): Float64Array =>
  Float64Array.from(l.filter((r) => !r.hidden).flatMap((r) => [r.p[0], Math.max(height(r.p[0], r.p[1]), 0) + r.lift, -r.p[1], r.high, r.every, r.surf ? 1 : 0]));
