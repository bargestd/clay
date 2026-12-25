// The person in the water, looked at in the full game with the city round it: the page's side of tools/swim/swimgame.mjs. Pictures go to
// docs/screens/look/swim (git-ignored) by the look server. Not part of the game.
/* eslint-disable @typescript-eslint/no-explicit-any */
import { CHR_OFF, CHR_REC, S as SNAP } from '../../src/game/shared';
import { IN_WATER } from '../../src/game/water';
import { OUT, ready, SHORE, wait } from '../shore/ridegame.ts';
export { ready };
const A = () => (window as any).__accra;
/** a key as the keyboard sends it: held, and pressed once (ridegame's moves the axes only) */
const key = (code: string, down: boolean): void => { dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true })); };
const frame = (): Promise<void> => new Promise((r) => requestAnimationFrame(() => r()));
/** the lagoon behind the beach at its deepest, and its level (public/data/v1/water.json, lake w527598401: 0.3 m under its shore's) */
const LAGOON = [9030, -5173, 3.96] as const;
/** [how far off the beach (m), which way they look from seaward (degrees), what is pressed for how long, what lies there: a craft's kind and how far ahead of them, or a block's height] */
type Act = { out: number; turn: number; press: readonly (readonly [readonly string[], number])[]; craft?: readonly [number, number]; high?: number };
export const ACTS: Record<string, Act> = {
  tread: { out: 46, turn: 180, press: [] },
  calm: { out: 46, turn: 90, press: [[['KeyW'], 4]] },
  fast: { out: 46, turn: 90, press: [[['ShiftLeft', 'KeyW'], 4]] },
  under: { out: 60, turn: 90, press: [[['KeyZ'], 1.2], [['KeyW'], 2.5]] },
  stand: { out: 46, turn: 180, press: [[['KeyZ'], 5]] },
  wade: { out: 1, turn: 0, press: [[['KeyW'], 9]] },
  dive: { out: 60, turn: 0, high: 1.2, press: [[['Space'], 0.1]] },
  high: { out: 90, turn: 0, high: 6, press: [[['Space'], 0.1]] },
  canoe: { out: 60, turn: 180, craft: [5, 3.6], press: [[['KeyF'], 0.1]] },
  ski: { out: 60, turn: 180, craft: [4, 3.4], press: [[['KeyF'], 0.1]] },
  boat: { out: 60, turn: 180, craft: [8, 4.2], press: [[['KeyF'], 0.1]] },
};
/** where they are (local x, y, height) and which way they look (degrees), whether they swim, and the breath */
export function you(): { x: number; y: number; z: number; heading: number; wet: boolean; breath: number } | null {
  const c: Float32Array | undefined = A().game?.snapshot;
  if (!c) return null;
  for (let i = 0; i < c[SNAP.nChr]; i++) {
    const o = CHR_OFF + i * CHR_REC;
    if (c[o + 8] !== c[SNAP.player]) continue;
    return { x: c[o] + c[SNAP.ox], y: -(c[o + 2] - c[SNAP.oy]), z: c[o + 1], heading: (((180 - (c[o + 3] * 180) / Math.PI) % 360) + 360) % 360, wet: c[SNAP.mode] === IN_WATER, breath: c[SNAP.breath] };
  }
  return null;
}
async function snap(name: string): Promise<void> {
  const body: string = await new Promise((r) => requestAnimationFrame(() => r((document.getElementById('c') as HTMLCanvasElement).toDataURL('image/jpeg', 0.9))));
  await fetch(`/__shot/swim/${name}.jpg`, { method: 'POST', body });
}
/** [degrees round from ahead of them, how far off, how high over the water] */
const VIEWS: Record<string, readonly [number, number, number]> = { side: [90, 3.2, 0.8], left: [-90, 3.2, 0.8], front: [15, 3, 0.7], back: [180, 3.6, 1.1], over: [170, 1.6, 4], far: [120, 14, 4], under: [90, 3, -0.6], wide: [80, 6, 2.2], quarter: [140, 4.4, 1.9] };
/** how high the water stands there as it is drawn; the last frames' lengths, ms */
const drawn = (x: number, y: number, lagoon: boolean): number => (lagoon ? A().gpuSea?.inland?.scene : A().gpuSea?.ocean)?.levelAt(x, -y) ?? NaN;
let paces: number[] = [];
async function shot(name: string, v: string, level: number): Promise<void> {
  const a = A(), g = a.game, free = g.o.free[0];
  if (v === 'game') { await frame(); return snap(name); }
  const [round, d, up] = VIEWS[v]!;
  g.setView('editor'); paces = [];
  g.input.enabled = true; // (the keys stay theirs while the eye is elsewhere)
  // (until five frames running came as a player's do: after a stall the sea drawn and the physics' are apart)
  for (let k = 0, even = 0, was = performance.now(); k < 90 && (k < 12 || even < 5); k++) {
    const n = you(), t = performance.now();
    even = t - was < 60 ? even + 1 : 0; paces.push(Math.round(t - was)); was = t;
    if (n) { const t = ((n.heading + round) * Math.PI) / 180, y = level + up; free.set({ x: n.x + Math.sin(t) * d, y, z: -(n.y + Math.cos(t) * d), yaw: -(t + Math.PI), pitch: Math.atan2((up < 0 ? n.z + 0.9 : Math.max(level + 0.1, n.z + 0.8)) - y, d) }); }
    await frame();
  }
  await snap(name);
  g.setView('game');
}
/** one act from its start: put there, pressed, and the views asked for, each so many seconds after the keys */
export async function act(pre: string, id: string, views: readonly (readonly [string, number])[], lagoon: boolean): Promise<unknown[]> {
  const g = A().game, x = ACTS[id]!, t = (OUT * Math.PI) / 180, look = t + (x.turn * Math.PI) / 180, log: unknown[] = [];
  let level: number = lagoon ? LAGOON[2] : 0;
  const p = lagoon ? [LAGOON[0], LAGOON[1]] : [SHORE[0] + Math.sin(t) * x.out, SHORE[1] + Math.cos(t) * x.out];
  g.setView('game');
  g.pg.scene('clear');
  await wait(0.3);
  if (x.high) g.pg.scene('block', { x: p[0]! - Math.sin(t) * 5, y: level + x.high - 0.25, z: -(p[1]! - Math.cos(t) * 5), hx: 5, hy: 0.25, hz: 1.6, heading: OUT });
  const from = x.high ? [p[0]! - Math.sin(t) * 0.75, p[1]! - Math.cos(t) * 0.75] : p;
  g.pg.scene('player', { x: from[0]!, z: -from[1]!, ...(x.high ? { y: level + x.high + 0.02 } : {}), heading: (look * 180) / Math.PI });
  await wait(1);
  for (let k = 0; k < 80 && !x.high; k++) { const n = you(); if (!n || !n.wet || n.breath > 0.998) break; await wait(0.1); }
  const n = you();
  if (x.craft && n) g.putCraft(x.craft[0], 0, n.x + Math.sin(look) * x.craft[1], level - 6, -(n.y + Math.cos(look) * x.craft[1]), look + (id === 'ski' ? 0 : Math.PI / 2), false);
  await wait(1);
  // (the views stand over the sea as the tide has it: taken for 0 the eye was 5 cm over Low's sheet)
  if (!lagoon) { const q = you(); let l = 0; for (let k = 0; k < 10; k++) { l += (await g.waterAt([q?.x ?? p[0], -(q?.y ?? p[1]!)]))[1]! / 10; await wait(0.08); } if (Math.abs(l) < 3) level = l; }
  const t0 = performance.now();
  // (the last of them stays down till the views are taken: in the lagoon the page loads for so long that he had stopped swimming, 25 Dec 2026)
  let taken = false;
  void (async () => { for (const [i, [codes, s]] of x.press.entries()) { for (const k of codes) key(k, true); await wait(s); if (i === x.press.length - 1 && s > 1) while (!taken) await frame(); for (const k of codes) key(k, false); } })();
  for (const [v, s] of views) {
    while (performance.now() - t0 < s * 1000) await frame();
    await shot(`${pre}${id}_${v}${s}`, v, level);
    const q = you();
    const at = q ? drawn(q.x, q.y, lagoon) : NaN;
    // (the physics' own water there, a moment later: its level, how broken, the surf's share of it)
    const w: Float32Array | null = q ? await A().game.waterAt([q.x, -q.y]) : null;
    log.push([v, s, q && [q.wet ? 'in' : 'out', +q.breath.toFixed(2), `feet ${(q.z - at).toFixed(2)} off the drawn water at ${at.toFixed(2)}, the physics' at ${w![1]!.toFixed(2)} (broken ${w![7]!.toFixed(1)}, surf ${w![8]!.toFixed(2)})`], paces.slice(-6).join(' ')]);
  }
  taken = true;
  // (Low and Medium: what the page itself takes for the lagoon's level, for the view from under it: src/render/water/plainFresh.ts)
  if (lagoon && !A().gpuSea) { const { place } = await import('../../src/render/placeWorker'), q = you()!, e = A().game.o.camera?.position; log.push(['the place worker', await place({ type: 'freshLevel', x: q.x, y: q.y } as never), 'the eye', e && [e.x, e.y, e.z].map((v: number) => +v.toFixed(1)), 'he', q]); }
  const most = x.press.reduce((a, b) => a + b[1], 0);
  while (performance.now() - t0 < most * 1000 + 100) await frame();
  return log;
}
