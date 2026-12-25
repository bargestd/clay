// The surf page's fish: a button takes the eye to a kind (beside it under the water, swimming along with it), over a shoal, to a fish that leaps,
// to the catch on the beach. Dev only.
import type { SeaLife } from '../render/seaLife';
import { FISH, FISH_INDEX } from '../render/seaLife/species';

interface Here {
  life(): Promise<SeaLife> | null;
  ground(x: number, y: number): number;
  /** the eye put there: east and north, m over the water, the way it looks and how far down (degrees) */
  look(x: number, y: number, up: number, heading: number, pitch: number): void;
  say(t: string): void;
  /** the boat that was watched let go */
  mine(): void;
}
/** how deep the sea is (m) where a kind is looked for */
const DEEP: Record<string, number> = { hammerhead: 26, white: 26, marlin: 45, tuna: 30, skipjack: 30, dolphinfish: 30 };
const deg = (r: number): number => (r * 180) / Math.PI;
/** the catch by the canoes on the sand (surf.ts), and the way to it (degrees) */
const CATCH = [9033.6, -5295.8] as const;

export function surfFish(h: Here) {
  let along: (() => void) | null = null, turn = 0;
  /** out from the beach to where the sea is so deep */
  const out = (deep: number, x = 9200): number => { let y = -5320; while (h.ground(x, y) > -deep && y > -30000) y -= deep > 8 ? 50 : 5; return y; };
  const face = (cam: number[], at: number[]): void => h.look(cam[0], -cam[2], cam[1], deg(Math.atan2(at[0] - cam[0], -(at[2] - cam[2]))), deg(Math.atan2(at[1] - cam[1], Math.hypot(at[0] - cam[0], at[2] - cam[2]))));
  const start = async (): Promise<SeaLife | null> => { h.mine(); along = null; const l = await h.life(); if (!l) h.say('Sea life is off'); else await l.show('', [0, 0], true); return l; };
  /** beside a fish of a kind, under the water, and along with it */
  const beside = async (id: string): Promise<void> => {
    const n = ++turn, l = await start(), y = out(DEEP[id] ?? 13);
    if (!l || n !== turn) return;
    h.look(9200, y, -4, 165, 0);
    const p = await l.show(id, [9205, y + 5]);
    if (n !== turn) return;
    if (!p) { h.say('Not in the sea here: try the lagoon'); return; }
    const a = p.where(l.time), off = p.cam.map((v, k) => v - a.p[k]), was = Math.atan2(a.fwd[0], a.fwd[2]);
    l.clock(null);
    // (the eye keeps its place beside it as it turns)
    along = () => { const q = p.where(l.time), r = Math.atan2(q.fwd[0], q.fwd[2]) - was, c = Math.cos(r), s = Math.sin(r); face([q.p[0] + off[0] * c + off[2] * s, Math.min(-0.4, q.p[1] + off[1]), q.p[2] - off[0] * s + off[2] * c], q.p); };
  };
  /** over the water, a shoal under it */
  const over = async (id: string): Promise<void> => {
    const n = ++turn, l = await start(), y = out(2.2);
    if (!l || n !== turn) return;
    h.look(9200, y, 3, 165, -45);
    const p = await l.show(id, [9200, y - 4]);
    if (n !== turn || !p) return;
    l.clock(null);
    face([p.look[0], 3.2, p.look[2] - 3], p.look);
  };
  /** beside where one goes through the surface, two seconds before it does */
  const leap = async (id: string): Promise<void> => {
    const n = ++turn, l = await start(), y = out(FISH[FISH_INDEX[id]].depth[0] > 10 ? 30 : 5);
    if (!l || n !== turn) return;
    h.look(9200, y, 3, 165, -20);
    const p = await l.leapOf(id, [9206, y + 6]);
    if (n !== turn) return;
    if (!p) { h.say('None that leaps here'); return; }
    l.skip(p.wait - 2);
    const m = Math.hypot(p.way[0], p.way[2]) || 1, f = [p.way[0] / m, p.way[2] / m], off = 4 * p.long + 1.6, at = [p.at[0] + f[0] * 0.6, 0.2, p.at[2] + f[1] * 0.6];
    face([at[0] - f[1] * off, 0.7 + 0.15 * off, at[2] + f[0] * off], at);
    h.say('It leaps in two seconds');
  };
  const caught = (): void => { turn++; h.mine(); along = null; const g = h.ground(CATCH[0], CATCH[1] - 3.2); h.look(CATCH[0], CATCH[1] - 3.2, Math.max(0, g) + 1.7, 0, -24); };
  return { beside, over, leap, caught, kinds: FISH.filter((f) => f.water !== 1).map((f) => [f.id, f.name] as const), tick: () => along?.(), free: () => { along = null; } };
}
