// Each craft alone on the sand or on the water from every side, the same way every time, on the shore's page
// (playground/shore.html?q=<preset>&hold=1&ui=0&wash=2). In the page:
//   const c = await import('/tools/shore/craftshots.ts'); window.job = c.all('u_')      (or c.one('u_', 7, true))
// saved to docs/screens/look/shore (git-ignored) by the dev server.
import { ROUND } from '../../src/playground/shoreCraft';
/* eslint-disable @typescript-eslint/no-explicit-any */
const S = () => (window as any).__shore;
/** the k-th of the page's list, from `views` of ROUND (left out: all) */
export async function one(pre: string, k: number, wet: boolean, views?: readonly string[]): Promise<number> {
  const s = S();
  s.craft.lay(!wet, wet, k);
  await s.play(1.2);
  let n = 0;
  for (const [name, round, far, up] of ROUND) {
    if (views && !views.includes(name)) continue;
    s.craft.to(k, wet, round, far, up);
    await s.play(0.15);
    await s.shot(`${pre}${k}${wet ? 'w' : 's'}_${name}`);
    n++;
  }
  return n;
}
export async function all(pre: string, which: readonly number[] = S().craft.all.map((_: unknown, k: number) => k), views?: readonly string[], on: readonly boolean[] = [false, true]): Promise<number> {
  let n = 0;
  for (const k of which) for (const wet of on) if (!wet || S().craft.all[k][3] > 3) n += await one(pre, k, wet, views);
  return n;
}
/** the rod in the hand: loose, bent, bent hard; its reel and its tip near by */
export async function rod(pre: string): Promise<void> {
  const s = S(), c = s.craft;
  c.lay(false, false);
  await c.hold(true);
  for (const [name, pull, slack, view] of [['loose', 0, 2, []], ['bent', 12, 0.2, []], ['hard', 50, 0, []], ['front', 25, 0, [3, 20]], ['reel', 12, 0.2, [0.7, 70, 1.35, 0.05]], ['reelleft', 12, 0.2, [0.7, 250, 1.5, 0.05]], ['tip', 12, 0.2, [1.0, 80, 1.6, 1.8]], ['far', 12, 0.4, [8, 70, 2]]] as [string, number, number, number[]][]) {
    c.held.pull = pull; c.held.slack = slack;
    c.toRod(...view);
    await s.play(0.4);
    await s.shot(`${pre}rod_${name}`);
  }
}
