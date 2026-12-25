// Fishing with the rod on the shore's page (playground/shore.html; wasm/accra-phys rod.rs, src/game/angling.ts): a button puts the player where
// one fishes from, the rod in their hands: on the wet sand, on a jetty (a block; nothing of the game's), in a canoe, on the fishing boat's after deck, by the lagoon.
// The game's own keys take it from there, or `by itself`: the cast, the strike and the reel pressed as a careful hand would.
import { button, buttons, group, note, row, select, toggle, type Items } from '../editor/ui/panel/items';
import { nameOf, weighs } from '../game/angling';
import { BTN, R, ROD, ROD_OFF } from '../game/shared';
import type { SPt } from '../shore/settings';
import type { ShoreLife } from './shoreLife';

export interface FishCtx {
  at(a: number, i: number): SPt; ground(x: number, y: number): number;
  life(): ShoreLife | null; loadLife(): Promise<void>;
  /** the game's eye, and the page's keys left to it; whether that is so; back to flying */
  seat(): void; seated(): boolean; free(): void; changed(keep?: boolean): void;
}
/** `out`: how far from the water's line (m); `high`: a block to stand on, its top over the sea; `block`: its half sizes, how far along from
 *  its middle one stands (m), its turn (degrees); `craft`: in one of these (craft_table.rs) */
interface Spot { id: string; name: string; out: number; high?: number; block?: readonly [number, number, number, number, number]; craft?: number; tip: string }
const SPOTS = [
  { id: 'beach', name: 'From the beach', out: -2.5, tip: 'On the wet sand, over the waves' },
  { id: 'rocks', name: 'From a rock', out: 13, high: 0.9, block: [1.3, 1.3, 1.6, 0.5, 25], tip: 'A block for a rock, 0.9 m over the sea, among the breakers' },
  { id: 'jetty', name: 'From a jetty', out: 34, high: 1.4, tip: 'A block 1.4 m over the sea' },
  { id: 'canoe', name: 'In a canoe', out: 60, craft: 5, tip: 'She lies at anchor, the paddle laid down, while the rod is out' },
  { id: 'boat', name: 'On the fishing boat', out: 90, craft: 8, tip: 'On her after deck: at the wheel, Y walks out there first' },
  { id: 'lagoon', name: 'By the lagoon', out: 0, tip: 'Tilapia, mullet and bonga live there' },
] as const satisfies readonly Spot[];
export type SpotId = (typeof SPOTS)[number]['id'];
const DOES = ['Put away', 'Ready', 'Winding up', 'Casting', 'It flies', 'Waiting', 'Something is at the bait', 'It has taken it', 'Playing it', 'Landing it', 'Landed'];
/** the lagoon's bank, and the way over its water (degrees): dry ground outside its outline with 44 m of water before it (its outline and its ground
 *  do not agree everywhere: in places it is drawn over ground a metre higher than it stands) */
const LAGOON = [9047.8, -5153.4, 230] as const;

export function shoreFish(c: FishCtx) {
  let coming: SpotId | null = null, on: SpotId | null = null, by = true, lost = false, told = '', wound = 1, caught = '';
  const seaward = (): number => { const a = c.at(0, 0), b = c.at(0, -10); return (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI; };
  const wait = (s: number): Promise<void> => new Promise((r) => setTimeout(r, s * 1000));
  const near = async (l: ShoreLife, p: SPt, r = 6): Promise<boolean> => { for (let k = 0; k < 100; k++) { const h = l.player(); if (h && Math.hypot(h[0] - p[0], h[1] - p[1]) < r) return true; await wait(0.05); } return false; };
  const now = (): { does: number; pull: number; out: number; left: number; fish: number } | null => {
    const s = c.life()?.game.snapshot;
    return s ? { does: s[ROD_OFF + R.does], pull: s[ROD_OFF + R.pull], out: s[ROD_OFF + R.out], left: s[ROD_OFF + R.left], fish: s[ROD_OFF + R.kind] } : null;
  };
  // ---- a careful hand: twenty times a second while it is asked for
  let since = performance.now(), was = -1, held = false;
  const hold = (l: ShoreLife, v: boolean): void => {
    if (v === held) return;
    held = v; l.game.input.held = v ? l.game.input.held | BTN.cast : l.game.input.held & ~BTN.cast;
    if (v) l.game.press(BTN.cast);
  };
  setInterval(() => {
    const l = c.life(), s = now();
    if (!l || !s || !on || !c.seated()) return;
    if (s.does !== was) { was = s.does; since = performance.now(); if (s.does === ROD.show && l.game.angling?.last?.what === 10) { const m = l.game.angling.last; caught = `${nameOf(m.a)}, ${Math.round(m.b * 100)} cm, ${weighs(m.c)}`; } }
    const t = `${s.does} ${Math.round(s.out)} ${Math.round(s.left * 10)}`;
    if (t !== told && !document.hidden) { told = t; c.changed(false); }
    if (!by) return;
    const for_ = (performance.now() - since) / 1000;
    if (s.does === ROD.idle) hold(l, for_ > 1.2);
    else if (s.does === ROD.wind) hold(l, for_ < wound);
    else if (s.does === ROD.take) hold(l, for_ > 0.25);
    else if (s.does === ROD.play) hold(l, held ? s.pull < 0.8 : s.pull < 0.5);
    else if (s.does === ROD.show) hold(l, for_ > 5);
    else hold(l, false);
  }, 50);

  const go = async (id: SpotId, o: { a?: number; seat?: boolean } = {}): Promise<boolean> => {
    if (coming) return false;
    coming = id; lost = false; caught = '';
    c.changed(false);
    try {
      if (!c.life()) await c.loadLife();
      const l = c.life();
      await l?.ready;
      if (!l) return false;
      hold(l, false);
      const x = SPOTS.find((k) => k.id === id)! as Spot, a = o.a ?? 14 + SPOTS.findIndex((k) => k.id === id) * 9, head = seaward();
      if (x.craft !== undefined) {
        const p = c.at(a, -x.out);
        l.game.putCraft(x.craft, 0, p[0], -6, -p[1], ((head + 20) * Math.PI) / 180, true);
        if (!(await near(l, p, 14))) return false;
      } else if (x.high) {
        const [hx, hy, hz, on, askew] = x.block ?? [5, 0.25, 1.6, 4.1, 0], mid = c.at(a, -x.out + on), p = c.at(a, -x.out);
        l.game.pg.scene('block', { x: mid[0], y: x.high - hy, z: -mid[1], hx, hy, hz, heading: head + askew });
        l.game.pg.scene('player', { x: p[0], z: -p[1], y: x.high + 0.02, heading: head });
        if (!(await near(l, p))) return false;
      } else {
        const p: SPt = id === 'lagoon' ? [LAGOON[0], LAGOON[1]] : c.at(a, -x.out);
        l.put('player', p[0], p[1], id === 'lagoon' ? LAGOON[2] : head);
        if (!(await near(l, p))) return false;
      }
      on = id;
      if (o.seat !== false) c.seat();
      await wait(0.6);
      if (now()?.does === ROD.away) l.game.press(BTN.rod);
      return true;
    } catch (e) { lost = true; throw e; } finally { coming = null; c.changed(false); }
  };
  return {
    all: SPOTS, go, now, get by() { return by; }, set by(v: boolean) { by = v; }, set wound(s: number) { wound = s; },
    items: (): Items => {
      const s = now(), x = SPOTS.find((k) => k.id === on);
      return [group('Fish with the rod', [
        row('You', coming ? 'You are coming: about ten seconds the first time' : lost ? 'You could not be brought in: load the page again' : c.seated() && x ? x.tip : 'Flying'),
        c.seated() && !!on && !!s && row('The rod', `${DOES[s.does] ?? ''}${s.does >= ROD.wait && s.does <= ROD.play ? `, ${Math.round(s.out)} m of line` : ''}${s.does === ROD.play ? `, it has ${Math.round(s.left * 100)}% left` : ''}`),
        !!caught && row('Caught', caught),
        buttons(...SPOTS.map((k) => button(k.name, () => { void go(k.id); }, { active: on === k.id && c.seated(), title: k.tip })), c.seated() && button('Back to flying', () => c.free())),
        toggle('Do it for me', by, (v) => { by = v; const l = c.life(); if (l) hold(l, false); c.changed(false); }, { hint: 'Casts, strikes and reels by itself, so it is seen without knowing how' }),
        by && select('How far it casts', String(wound), [{ value: '0.3', label: 'Short' }, { value: '0.7', label: 'Half' }, { value: '1', label: 'Far' }, { value: '1.3', label: 'As far as it goes' }], (v) => { wound = Number(v); }),
        note('Y takes the rod out and puts it away. Hold the left mouse button to wind up, let go to cast. As the float goes under, click. Hold to reel, ease off when the bar turns red.', { inline: true }),
      ], { key: 'shore-fish' })];
    },
  };
}
export type ShoreFish = ReturnType<typeof shoreFish>;
