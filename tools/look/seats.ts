// Whoever sits in a craft, seat by seat, looked at close to in the full game: the page's side of tools/look/seats.mjs. The game itself only ever puts the
// player at her helm; the other seats are asked for through a message seats.mjs adds to the worker as it is served. Not part of the game.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { S as SNAP, V, VEH_OFF, VEH_REC } from '../../src/game/shared';
import { SHORE, OUT, now, ready, wait } from '../shore/ridegame.ts';
export { ready };
const A = () => (window as any).__accra;
const frame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));
const line = new BroadcastChannel('look-seat');
/** what the worker says of the player and the craft: craft_doing (3: sat), how far feet and hands are from where they are put (m) */
const ask = (seat = -1): Promise<{ doing: number; gap: number[] }> => new Promise((ok) => {
  line.onmessage = (e) => ok(e.data);
  A().game.send({ type: 'look-seat', seat });
});
type P = readonly [number, number, number];
/** her place and turn in the newest snapshot */
function pose(): { at: P; q: readonly [number, number, number, number] } | null {
  const c: Float32Array = A().game.snapshot;
  for (let i = 0; i < c[SNAP.nVeh]; i++) {
    const o = VEH_OFF + i * VEH_REC;
    if (c[o + V.flags] & 4) return { at: [c[o] + c[SNAP.ox], c[o + 1], c[o + 2] - c[SNAP.oy]], q: [c[o + 3], c[o + 4], c[o + 5], c[o + 6]] };
  }
  return null;
}
/** from her axes (x ahead, y up, z right) to the world's */
function out(p: P): P | null {
  const h = pose();
  if (!h) return null;
  const [x, y, z, w] = h.q, [a, b, c] = p;
  const tx = 2 * (y * c - z * b), ty = 2 * (z * a - x * c), tz = 2 * (x * b - y * a);
  return [h.at[0] + a + w * tx + y * tz - z * ty, h.at[1] + b + w * ty + z * tx - x * tz, h.at[2] + c + w * tz + x * ty - y * tx];
}
/** the eye at `eye`, looking at `to` (her axes), going with her */
async function shot(name: string, eye: P, to: P): Promise<void> {
  const free = A().game.o.free[0];
  A().game.setView('editor');
  // (the camera's floor is a man's eye over the ground, a metre more over the sea: here it goes down among the thwarts)
  free.groundAt = () => -99;
  for (let k = 0; k < 10; k++) {
    const e = out(eye), t = out(to);
    if (e && t) { const [dx, dy, dz] = [t[0] - e[0], t[1] - e[1], t[2] - e[2]]; free.set({ x: e[0], y: e[1], z: e[2], yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(dy, Math.hypot(dx, dz)) }); }
    await frame();
  }
  const body: string = await new Promise((r) => requestAnimationFrame(() => r((document.getElementById('c') as HTMLCanvasElement).toDataURL('image/jpeg', 0.9))));
  await fetch(`/__shot/craft-seats/${name}.jpg`, { method: 'POST', body });
  delete free.groundAt;
}
/** each view: the eye and what it looks at, from the seat (her axes) */
const VIEWS: readonly [string, P, P][] = [
  ['ahead', [1.9, 0.95, 1.2], [0, 0.25, 0]], ['right', [0.15, 0.55, 2.4], [0.1, 0.2, 0]], ['left', [0.15, 0.55, -2.4], [0.1, 0.2, 0]],
  ['behind', [-1.9, 0.9, -0.7], [0, 0.2, 0]], ['over', [-0.3, 2.3, 0.25], [0.15, 0, 0]], ['under', [1.15, 0.1, 0.3], [0, 0.02, 0]],
  ['feet', [1.35, 0.85, 0.1], [0.4, -0.65, 0]], ['far', [3.2, 2.6, 6.5], [0, 0.2, 0]],
];
/** close round a hand that steers: the eye from it */
const CLOSE: readonly [string, P][] = [
  ['h-above', [-0.05, 0.95, 0.12]], ['h-ahead', [0.95, 0.3, 0.2]], ['h-right', [0.1, 0.12, 0.95]], ['h-aft', [-0.75, 0.55, 0.35]], ['h-inside', [0.3, 0.6, -0.7]], ['h-below', [0.45, -0.3, 0.65]],
];
/** kind `kind` on the water, the player in each of `seats` ([place in her], in the table's order); `hand`: and close round that */
export async function sit(pre: string, kind: number, seats: readonly P[], hand: P | null = null, away = 60): Promise<unknown[]> {
  const g = A().game, t = (OUT * Math.PI) / 180, x = SHORE[0] + Math.sin(t) * away, y = SHORE[1] + Math.cos(t) * away, log: unknown[] = [];
  g.setView('game');
  g.putCraft(kind, 0, x, -6, -y, ((OUT + 70) * Math.PI) / 180, true);
  for (let k = 0; k < 200; k++) { await wait(0.1); const n = now(); if (n && Math.hypot(n.x - x, n.z + y) < 25 && n.mode === 5) break; }
  await wait(2.5);
  // (she is drawn some seconds after she is put there the first time: her model is made by a worker)
  g.setView('editor');
  const drawn = (): boolean => !!g.draw?.craft?.drawn?.berths?.some((b: any) => b?.kind === kind && b.group?.visible);
  let late = 0;
  for (; late < 200 && !drawn(); late++) await wait(0.1);
  log.push(['drawn after', late / 10, drawn()]);
  await wait(0.5);
  for (let i = 0; i < seats.length; i++) {
    const from = performance.now(), s = seats[i];
    if (i) { await ask(i); for (let k = 0; k < 150; k++) { await wait(0.1); if ((await ask()).doing === 3) break; } await wait(1.2); }
    const r = await ask();
    log.push([i, Math.round(performance.now() - from) / 1000, r.doing, r.gap.map((v) => Math.round(v * 1000) / 1000)]);
    for (const [n, e, to] of VIEWS) await shot(`${pre}${i}_${n}`, [s[0] + e[0], s[1] + e[1], n === 'under' ? s[2] * 0.4 + 0.12 : s[2] + e[2]], [s[0] + to[0], s[1] + to[1], s[2] + to[2]]);
    if (hand && !i) for (const [n, e] of CLOSE) await shot(`${pre}${i}_${n}`, [hand[0] + e[0], hand[1] + e[1], hand[2] + e[2]], hand);
  }
  g.setView('game');
  return log;
}
