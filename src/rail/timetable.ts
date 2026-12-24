// The trains' timetable (Kobina, 30 Oct 2026: Pesa's Link, unit 002, Tema Harbour to Afienya; a second unit on the old
// line from Accra Central to Tema). Where a train is follows from the clock alone: it shuttles end to end, standing at
// each station. src/rail/trains.ts draws the trains where this puts them; the street simulation shuts each level
// crossing before them from the same clock (src/workers/sim.worker.ts, `shutAt`; README D5: the flagman stops the road
// 45 to 60 s before a train and opens it once the train is clear). No three.js here: both import it.
//
// Cost: a binary search of a train's few dozen legs and a few multiplications; `shutAt`, every quarter second in the
// street simulation's worker, two of those a train and a comparison a crossing (90), nothing allocated.

export interface RouteFile { version: number; step: number;
  routes: { id: string; name: string; gauge: number; n: number; x0: number; y0: number; dx: number[]; dy: number[]; up: [number, number[]][]; stations: [string, number][] }[] }

/** along the train from its joint (the middle bogie): the end bogies, the noses */
export const BOGIE = 16.82, NOSE = 21.87;
const DWELL = 40, TURN = 150;        // s at a station, at either end before going back
const ACCEL = 0.7;                   // m/s2, starting and stopping

/** a shuttle's timetable: legs of running and standing, out and back, as (start time, start s, end s, kind) */
export interface Leg { t0: number; t1: number; s0: number; s1: number; run: boolean; vmax: number }
function timetable(stops: number[], vmax: number): { legs: Leg[]; period: number } {
  const legs: Leg[] = [];
  let t = 0;
  const go = (seq: number[]) => {
    for (let k = 0; k < seq.length; k++) {
      const dwell = k === 0 ? TURN : DWELL;
      legs.push({ t0: t, t1: t + dwell, s0: seq[k], s1: seq[k], run: false, vmax });
      t += dwell;
      if (k === seq.length - 1) break;
      const d = Math.abs(seq[k + 1] - seq[k]);
      // accelerate, run at vmax, brake (or a triangle where the stations are close)
      const T = d >= (vmax * vmax) / ACCEL ? d / vmax + vmax / ACCEL : 2 * Math.sqrt(d / ACCEL);
      legs.push({ t0: t, t1: t + T, s0: seq[k], s1: seq[k + 1], run: true, vmax });
      t += T;
    }
  };
  go(stops);
  go([...stops].reverse());
  return { legs, period: t };
}

/** where a running leg has got to after `dt` seconds */
function along(l: Leg, dt: number): number {
  const d = Math.abs(l.s1 - l.s0), sg = Math.sign(l.s1 - l.s0), T = l.t1 - l.t0;
  let x: number;
  const v = Math.min(l.vmax, Math.sqrt(d * ACCEL));
  const ta = v / ACCEL;
  if (dt < ta) x = 0.5 * ACCEL * dt * dt;
  else if (dt > T - ta) { const r = T - dt; x = d - 0.5 * ACCEL * r * r; }
  else x = 0.5 * ACCEL * ta * ta + v * (dt - ta);
  return l.s0 + sg * Math.min(d, Math.max(0, x));
}

/** one train on one route (routes.json's order): its timetable, its place in it, the route's length (m) */
export interface Shuttle { legs: Leg[]; period: number; offset: number; length: number; gauge: number }

/** the routes' trains: 002 on Tema Harbour - Afienya (the line's speed, 100 km/h), the second on the old line, held to
 *  50 km/h; the joint is kept a train's half-length from the ends */
export function shuttles(file: RouteFile): Shuttle[] {
  return file.routes.map((r) => {
    const length = (r.n - 1) * file.step, half = NOSE + 2;
    const stops = r.stations.map(([, s]) => Math.min(length - half, Math.max(half, s)))
      .filter((s, i, a) => i === 0 || s - a[i - 1] > 60);
    const { legs, period } = timetable(stops, r.gauge === 1435 ? 27.8 : 13.9);
    return { legs, period, offset: r.gauge === 1435 ? 0 : period * 0.35, length, gauge: r.gauge };
  });
}

/** the time into a train's period at `t` seconds on the trains' clock (the scene's clock: main.ts sNow / 1000) */
export function phase(tr: Shuttle, t: number): number { return (((t + tr.offset) % tr.period) + tr.period) % tr.period; }

/** the leg a train is in at `tt` seconds into its period (a binary search over the legs) */
export function legAt(tr: Shuttle, tt: number): number {
  let lo = 0, hi = tr.legs.length - 1;
  while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (tr.legs[mid].t0 <= tt) lo = mid; else hi = mid - 1; }
  return lo;
}

/** the joint's place along its route at `t` (m) */
export function placeAt(tr: Shuttle, t: number): number {
  const tt = phase(tr, t), l = tr.legs[legAt(tr, tt)];
  return l.run ? along(l, tt - l.t0) : l.s0;
}

/** how near a train is (s) when even the bold stop for it: the okadas that slip past the flag do it before this
 *  (02-level-crossings.md 3: Sakumono 2012, Avenor 2025) */
export const NEAR = 15;

/** the crossings' shut flags at `t` into `shut` (1: a train is coming within the crossing's warning, is on it, or
 *  has not cleared it; 2: and it is within NEAR seconds of it, or on it), from each crossing's route and place along
 *  it (`route`: -1 where no train runs, `rs` m, the road's middle, `half` m, half its extent along the track, `warn` s);
 *  true if any changed. The train is on the road from its nose at `rs - half` until its tail is past `rs + half`, 2 m
 *  more each way (a point at `rs` alone opened a wide road, Beach Road's 28 m, with the train's tail on half of it). The train's sweep from now to `warn`
 *  seconds on is taken: it never turns round inside one (it stands at an end for TURN s) */
export function shutAt(sh: Shuttle[], route: Int16Array, rs: Float64Array, half: Float32Array, warn: Float32Array, t: number, shut: Uint8Array): boolean {
  let changed = false;
  for (let i = 0; i < route.length; i++) {
    const r = route[i];
    let v = 0;
    if (r >= 0 && r < sh.length) {
      const a = placeAt(sh[r], t), b = placeAt(sh[r], t + warn[i]);
      const e = NOSE + 2 + half[i], lo = Math.min(a, b) - e, hi = Math.max(a, b) + e;
      if (rs[i] >= lo && rs[i] <= hi) {
        const c = placeAt(sh[r], t + NEAR);
        v = rs[i] >= Math.min(a, c) - e && rs[i] <= Math.max(a, c) + e ? 2 : 1;
      }
    }
    if (shut[i] !== v) { shut[i] = v; changed = true; }
  }
  return changed;
}
