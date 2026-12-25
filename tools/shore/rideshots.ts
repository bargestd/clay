// The craft that are ridden, shot on the shore's page (playground/shore.html?q=<preset>&hold=1&ui=0&wash=2&qset=sounds:0,...). In the page:
//   const r = await import('/tools/shore/rideshots.ts'); window.job = r.strip('u_', 'ski')
// saved to docs/screens/look/shore (git-ignored) by the dev server (tools/vite.shore.config.ts).
/* eslint-disable @typescript-eslint/no-explicit-any */
import { BT, CHR_HEAD, CHR_OFF, CHR_REC, S as SNAP, V, VEH_OFF, VEH_REC } from '../../src/game/shared';
const S = () => (window as any).__shore;
export interface Now { x: number; y: number; z: number; heading: number; kmh: number; mode: number; slot: number; person: [number, number, number] | null }
/** the player's craft (or car) as the newest snapshot has it: three.js world x, y, z; its heading (degrees) */
export function now(): Now | null {
  const g = S().life?.game, c: Float32Array | undefined = g?.snapshot;
  if (!c) return null;
  const h = S().life.player(), person: [number, number, number] | null = h ? [h[0], h[2], -h[1]] : null;
  for (let i = 0; i < c[SNAP.nVeh]; i++) {
    const o = VEH_OFF + i * VEH_REC;
    if (!(c[o + V.flags] & 4)) continue;
    const [qx, qy, qz, qw] = [c[o + 3], c[o + 4], c[o + 5], c[o + 6]], fx = 1 - 2 * (qy * qy + qz * qz), fz = 2 * (qx * qz - qw * qy);
    return { x: c[o] + c[SNAP.ox], y: c[o + 1], z: c[o + 2] - c[SNAP.oy], heading: (Math.atan2(fx, -fz) * 180) / Math.PI, kmh: c[SNAP.speed] * 3.6, mode: c[SNAP.mode], slot: c[o + V.slot], person };
  }
  return { x: person?.[0] ?? 0, y: person?.[1] ?? 0, z: person?.[2] ?? 0, heading: h?.[3] ?? 0, kmh: 0, mode: c[SNAP.mode], slot: -1, person };
}
/** keys held for `sec` seconds, drawn all the while */
export async function hold(keys: string[], sec: number): Promise<void> {
  for (const k of keys) S().key(k, true);
  await S().play(sec);
  for (const k of keys) S().key(k, false);
}
/** the page's own eye `d` m from the craft, `round` degrees from its bow (its right first), `up` m over it, looking at `aim` m over it */
export function eye(d: number, round: number, up: number, aim = 0.6): void {
  const n = now(), s = S();
  if (!n) return;
  const t = ((n.heading + round) * Math.PI) / 180, x = n.x + Math.sin(t) * d, z = n.z - Math.cos(t) * d, g = s.ground.heightAt(x, -z);
  s.life.game.setView('editor');
  s.look(x, -z, n.y + up - g, ((t * 180) / Math.PI + 180) % 360, (Math.atan2(aim - up, d) * 180) / Math.PI);
}
/** a shot by the page's eye placed on the frame before, the keys as they are; the game's eye again after */
export async function shot(name: string, d: number, round: number, up: number, aim?: number): Promise<void> {
  const s = S();
  eye(d, round, up, aim); await s.play(0.05); eye(d, round, up, aim); await s.play(0.03);
  await s.shot(name);
}
export const ROUND: readonly [string, number, number, number][] = [['bow', 25, 1, 1], ['right', 90, 1, 0.8], ['stern', 200, 1.1, 1.1], ['left', 270, 1, 0.8], ['over', 150, 0.8, 2.6]];
/** one brought there, the page drawn all the while (with `hold=1` it is not drawn by itself, and the game waits for its frames) */
export async function bring(id: string, o: { turn?: number; out?: number; a?: number; sand?: boolean } = {}): Promise<boolean> {
  let done: boolean | null = null, bad: unknown = null;
  S().ride.go(id, o).then((r: boolean) => { done = r; }, (e: unknown) => { done = false; bad = e; });
  for (let k = 0; k < 400 && done === null; k++) await S().play(0.1);
  if (bad) throw bad;
  return done === true;
}
/** put on the water, still, seen all round and near; then under way, by the game's eye and all round; then turning */
export async function strip(pre: string, id: string, size = id === 'ski' ? 4.2 : id === 'paddle' ? 5.5 : 12, o: { turn?: number; out?: number } = {}): Promise<unknown[]> {
  const s = S(), log: unknown[] = [];
  const put = await bring(id, o);
  await s.play(3);
  log.push(['put', put, now()]);
  await s.shot(`${pre}${id}_0game`);
  for (const [n, r, k, up] of ROUND) await shot(`${pre}${id}_1${n}`, size * k, r, up * size * 0.32 + 0.5);
  s.life.game.setView('game');
  s.key('KeyW', true);
  await s.play(5);
  log.push(['way', now()]);
  await s.shot(`${pre}${id}_2game`);
  for (const [n, r, k, up] of ROUND) { await shot(`${pre}${id}_3${n}`, size * k * 1.15, r, up * size * 0.32 + 0.5); }
  s.life.game.setView('game');
  s.key('KeyD', true);
  await s.play(1.6);
  log.push(['turn', now()]);
  await s.shot(`${pre}${id}_4game`);
  await shot(`${pre}${id}_4stern`, size * 1.2, 190, size * 0.4 + 0.5);
  await shot(`${pre}${id}_4bow`, size * 1.2, 20, size * 0.3 + 0.5);
  s.key('KeyD', false); s.key('KeyW', false);
  s.life.game.setView('game');
  return log;
}
/** the eye `d` m from who rides, `round` degrees from the way the craft goes, `up` m over the middle of the rider's hands, looking at them */
function near(d: number, round: number, up: number): void {
  const n = now(), s = S(), at = hands();
  if (!n || !at) return;
  const t = ((n.heading + round) * Math.PI) / 180, x = at[0] + Math.sin(t) * d, z = at[2] - Math.cos(t) * d, g = s.ground.heightAt(x, -z);
  s.life.game.setView('editor');
  s.look(x, -z, at[1] + up - g, ((t * 180) / Math.PI + 180) % 360, (Math.atan2(-up, d) * 180) / Math.PI);
}
/** the middle of the player's two hands as drawn (three.js world), from their live row: the hands' bones are 7 and 10 (wasm/accra-phys anim.rs) */
function hands(): [number, number, number] | null {
  const g = S().life?.game, d = g?.draw, c: Float32Array | undefined = g?.snapshot;
  if (!c || !d) return null;
  for (let i = 0; i < c[SNAP.nChr]; i++) {
    const o = CHR_OFF + i * CHR_REC;
    if (c[o + 8] !== c[SNAP.player]) continue;
    // (a bone's three rows, laid over its place at rest: the hands hang at 0.21, 0.85)
    const yaw = c[o + 3], cs = Math.cos(yaw), sn = Math.sin(yaw), sum = [0, 0, 0];
    for (const [b, x] of [[7, 0.21], [10, -0.21]]) for (let k = 0; k < 3; k++) { const r = o + CHR_HEAD + b * 12 + k * 4; sum[k] += 0.5 * (c[r] * x + c[r + 1] * 0.85 + c[r + 3]); }
    return [c[o] + c[SNAP.ox] + cs * sum[0] + sn * sum[2], c[o + 1] + sum[1], c[o + 2] - c[SNAP.oy] - sn * sum[0] + cs * sum[2]];
  }
  return null;
}
/** the rider close: hands from ahead, either side, above and behind; the whole of them from four sides */
export async function rider(pre: string): Promise<void> {
  const s = S();
  for (const [n, d, r, up] of [['hands_ahead', 0.9, 15, 0.35], ['hands_right', 0.9, 85, 0.3], ['hands_left', 0.9, 275, 0.3], ['hands_over', 0.35, 180, 0.95], ['all_ahead', 2.4, 30, 0.5], ['all_right', 2.4, 95, 0.4], ['all_behind', 2.4, 200, 0.8], ['all_left', 2.4, 265, 0.4]] as const) {
    near(d, r, up); await s.play(0.05); near(d, r, up); await s.play(0.03);
    await s.shot(`${pre}${n}`);
  }
  s.life.game.setView('game');
}
/** each of these brought and its rider shot close, still and with the throttle on: `job` in the page's window while it goes, what went wrong in what it gives back */
export async function riders(pre: string, ids: readonly string[] = ['ski', 'paddle', 'canoe', 'boat', 'quad', 'large', 'largest']): Promise<unknown[]> {
  const log: unknown[] = [];
  for (const id of ids) {
    const ok = await bring(id).catch((e: unknown) => String(e));
    await S().play(2.5);
    log.push([id, ok, now()]);
    if (ok !== true) continue;
    await rider(`${pre}${id}_0`);
    S().key('KeyW', true);
    await S().play(2.2);
    await rider(`${pre}${id}_1`);
    S().key('KeyW', false);
    log.push(now());
  }
  return log;
}
/** `sec` seconds with these keys down, what the craft does written twice a second; a shot of the game's eye at each of `shots` (s) */
export async function trace(keys: string[], sec: number, shots: readonly number[] = [], pre = 't_'): Promise<string[]> {
  const s = S(), out: string[] = [];
  s.life.game.setView('game');
  for (const k of keys) s.key(k, true);
  let next = 0;
  for (let t = 0; t < sec; t += 0.5) {
    let slam = 0, up = 1, plane = 0;
    for (let k = 0; k < 10; k++) {
      await s.play(0.05);
      const c: Float32Array = s.life.game.snapshot, n = now();
      if (n && n.slot >= 0) for (let i = 0; i < c[SNAP.nVeh]; i++) { const o = VEH_OFF + i * VEH_REC; if (c[o + V.slot] === n.slot) { slam = Math.max(slam, c[o + BT.slam]); plane = c[o + BT.plane]; up = Math.min(up, 1 - 2 * (c[o + 3] ** 2 + c[o + 5] ** 2)); } }
    }
    const n = now();
    if (n) out.push(`${(t + 0.5).toFixed(1)} m${n.mode} ${n.kmh.toFixed(0)}km/h y${n.y.toFixed(2)} h${n.heading.toFixed(0)} x${n.x.toFixed(0)} z${n.z.toFixed(0)} slam ${slam.toFixed(2)} up ${up.toFixed(2)} plane ${plane.toFixed(2)}`);
    if (next < shots.length && t + 0.5 >= shots[next]) await s.shot(`${pre}${shots[next++]}`);
  }
  for (const k of keys) s.key(k, false);
  return out;
}
