// What one may do at the hero's dock, asked as he steps on to it (Kobina, 2 Jan 2027: "I wan to be asked what to do when I get to the dock bridge at the hero house. choosing what to do takes that path
// partly like dive into water, climbs jet ski, enters boat, or sit on bridge and fish from there"). The question is the kit's (src/game/kit/ask.ts); the walking and what is done there are the
// physics' (wasm/accra-phys errand.rs), told once. Here is where: the dock's own places, and which of its craft is still there.
//
// Cost: while he is within 60 m of it, a place turned into the dock's own axes a frame. (TypeScript: the hand-over between the page's parts; nothing is worked out.)
import { ERRAND, ERRAND_EV, type GameResponse } from '../game/shared';
import type { Ask, Question } from '../game/kit/ask';

export interface DockGame {
  ask: Ask;
  /** where there is one, the player is taken there and does it */
  errand(e: { way: Float64Array; to: number; act: number; heading: number; kind: number }): void;
  onErrand: ((m: Extract<GameResponse, { type: 'errand' }>) => void) | null;
  /** one of this kind lies within so many metres of x, y (north), to be taken */
  craftBy(kind: number, x: number, y: number, far: number): boolean;
  /** the fishing rod is in his hands */
  readonly angles: boolean;
  hud(text: string, seconds: number): void;
}
/** the points he walks by, in the dock's own axes (x across it, y towards the land, how high over the sea; then which comes before it): the jetty's landward end, where the ways down turn off,
 *  either platform, either stair's foot, before the boat, before the jet ski, the open side by the jetty's end and its edge. Each lies on one of its floors (tools/home/dock.mjs looks) */
export const WAY: readonly (readonly [number, number, number, number])[] = [
  [0, 24.5, 2.6, -1], [0, -21.3, 2.6, 0], [2.26, -21.3, 2.6, 1], [2.26, -26.5, 0.75, 2], [2.75, -31.97, 0.75, 3], [-2.26, -21.3, 2.6, 1], [-2.26, -26.5, 0.75, 5], [-2.75, -29.35, 0.75, 6], [0, -36.2, 2.6, 1], [-0.76, -36.2, 2.6, 8]];
const BOAT = 4, SKI = 7, EDGE = 9;
/** the kinds (wasm/accra-sea craft_table.rs) */
const FISHING_BOAT = 8, JET = 4;
/** asked again so long after something was done, or given up (s) */
const AGAIN = 2.5;

export class DockPlay {
  /** under way, or sitting there, till the physics says it is over */
  private busy = false;
  /** he would rather look round: not asked again till he has been off it */
  private left = false;
  private rest = 0;
  /** what else there is to say while he sits, in so many seconds (the rod's own line comes first: src/game/angling.ts) */
  private hint = 0;
  private asked: Question | null = null;
  constructor(private readonly g: DockGame) { g.onErrand = (m) => this.said(m); }

  /** once a frame: where the dock stands (east, north, up, its turn), the player (three's x, z, heading, height) and how he goes (1 on foot) */
  frame(dock: readonly [number, number, number, number] | null, at: Float32Array, how: number, dt: number): void {
    let on = false, x = 0, y = 0;
    if (dock && how > 0) {
      const e = at[0] - dock[0], n = -at[1] - dock[1], c = Math.cos(dock[3]), s = Math.sin(dock[3]);
      if (e * e + n * n < 3600) { x = e * c + n * s; y = n * c - e * s; const m = this.asked ? 0.8 : 0; // (on its boards, not on the sand under them)
        on = how === 1 && at[3] - dock[2] > (y > -23 ? 2.3 : 0.6) && Math.abs(x) < 3.5 + m && y < 24.6 + m && y > -45.5; }
    }
    if (this.rest > 0) this.rest -= dt;
    if (this.hint > 0 && (this.hint -= dt) <= 0) this.g.hud('Move to get up', 4);
    if (!on) { if (how !== 1 || !dock || Math.abs(y) > 50) this.busy = false; if (!this.busy) this.left = false; this.hide(); return; }
    if (this.busy || this.left || this.rest > 0 || !this.g.ask.live || this.g.angles) { this.hide(); return; }
    if (!this.asked) this.put(dock!);
  }
  private hide(): void { if (this.asked) { if (this.g.ask.now === this.asked) this.g.ask.away(); this.asked = null; } }

  private put(dock: readonly [number, number, number, number]): void {
    const c = Math.cos(dock[3]), s = Math.sin(dock[3]), world = (x: number, y: number): [number, number] => [dock[0] + x * c - y * s, dock[1] + x * s + y * c];
    const way = Float64Array.from(WAY.flatMap(([x, y, z, from]) => { const [e, n] = world(x, y); return [e, dock[2] + z, -n, from]; }));
    /** a person's heading, looking (x, y) of the dock's */
    const facing = (x: number, y: number): number => Math.atan2(x * c - y * s, -(x * s + y * c));
    const go = (to: number, act: number, heading: number, kind = -1) => (): void => { this.asked = null; this.busy = true; this.g.errand({ way, to, act, heading, kind }); };
    const lies = (kind: number, k: number): boolean => { const [e, n] = world(WAY[k][0], WAY[k][1]); return this.g.craftBy(kind, e, n, kind === JET ? 5 : 6.5); };
    const choices = [{ label: 'Dive into the water', do: go(EDGE, ERRAND.dive, facing(-1, 0)) }];
    if (lies(JET, SKI)) choices.push({ label: 'Get on the jet ski', do: go(SKI, ERRAND.craft, facing(-1, 0), JET) });
    if (lies(FISHING_BOAT, BOAT)) choices.push({ label: 'Board the boat', do: go(BOAT, ERRAND.craft, facing(1, 0), FISHING_BOAT) });
    choices.push({ label: 'Sit and fish', do: go(EDGE, ERRAND.fish, facing(-1, 0)) }, { label: 'Just look around', do: () => { this.asked = null; this.left = true; } });
    this.g.ask.put(this.asked = { title: 'What will you do?', choices });
  }
  private said(m: Extract<GameResponse, { type: 'errand' }>): void {
    if (m.what === ERRAND_EV.begun) { this.busy = true; return; }
    if (m.what === ERRAND_EV.done && m.act >= ERRAND.sit) { this.hint = 6; return; }
    this.busy = false; this.hint = 0; this.rest = AGAIN;
  }
}
