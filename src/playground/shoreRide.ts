// The craft to ride on the shore's page (playground/shore.html; wasm/accra-phys boat.rs, craft_ride.rs): a button puts one on the water off the
// beach with the player at its helm, or on the sand for them to push off by hand, and the game's own keys take it from there. A quad too, on the
// sand. Nothing here is the game's: the physics is asked for one there, as its own keys 4 to 8 ask for one before the player.
import { button, buttons, group, note, row, select, slider, toggle, type Items } from '../editor/ui/panel/items';
import type { SPt } from '../shore/settings';
import type { ShoreLife } from './shoreLife';

export interface RideCtx {
  at(a: number, i: number): SPt; look(x: number, y: number, agl: number, heading: number, pitch: number): void;
  life(): ShoreLife | null; loadLife(): Promise<void>;
  /** the game's eye, and the page's keys left to it; whether that is so; back to flying */
  seat(): void; seated(): boolean; free(): void;
  /** how high the waves stand, and asked for, another height (m) */
  waves(m?: number): number; changed(keep?: boolean): void; wakes: number;
}
/** a craft: what the button says, its kind (wasm/accra-sea craft_table.rs), how many paintings it has, how far out it is put, how long it is (m) */
const CRAFT = [
  { id: 'ski', name: 'Jet ski', kind: 4, designs: 3, out: 46, long: 3.4, keys: 'W thrust, A and D steer (only under power), S slower and back, Space hard over, Shift full power' },
  { id: 'paddle', name: 'Canoe with a paddle', kind: 5, designs: 4, out: 40, long: 6, keys: 'W a stroke, side after side; with A or D the strokes turn her; S backwards, Space the blade held against the water, Shift harder' },
  { id: 'canoe', name: 'Canoe with an outboard', kind: 0, designs: 4, out: 60, long: 14, keys: 'W throttle, A and D the tiller, S astern' },
  { id: 'large', name: 'Large canoe', kind: 6, designs: 4, out: 70, long: 17, keys: 'W throttle, A and D the tiller, S astern: heavier' },
  { id: 'largest', name: 'Purse-seine canoe', kind: 7, designs: 4, out: 90, long: 21, keys: 'W throttle, A and D the tiller, S astern: the heaviest' },
  { id: 'boat', name: 'Fishing boat', kind: 8, designs: 1, out: 90, long: 10, keys: 'W throttle, A and D the wheel, S astern; F leaves the wheel to walk her deck, F by the wheel takes it again' },
] as const;
export type RideId = (typeof CRAFT)[number]['id'] | 'quad';

export function shoreRide(c: RideCtx) {
  let coming: RideId | null = null, on: RideId | null = null, design = 0, lost = false;
  /** seaward, as the page's headings have it (degrees) */
  const seaward = (): number => { const a = c.at(0, 0), b = c.at(0, -10); return (Math.atan2(b[0] - a[0], b[1] - a[1]) * 180) / Math.PI; };
  const near = async (l: ShoreLife, p: SPt): Promise<boolean> => {
    for (let k = 0; k < 100; k++) { const h = l.player(); if (h && Math.hypot(h[0] - p[0], h[1] - p[1]) < 14) return true; await new Promise((r) => setTimeout(r, 50)); }
    return false;
  };
  /** one put there; `sand`: ashore by the water's edge, the player on foot behind its stern, their face to the sea; `turn` degrees from seaward; `a` along the beach */
  const go = async (id: RideId, o: { sand?: boolean; turn?: number; a?: number; out?: number; seat?: boolean } = {}): Promise<boolean> => {
    if (coming) return false;
    coming = id; lost = false;
    c.changed(false);
    try {
      if (!c.life()) await c.loadLife();
      const l = c.life();
      await l?.ready;
      if (!l) return false;
      const k = CRAFT.find((x) => x.id === id), a = o.a ?? -10, head = seaward() + (o.turn ?? (k && !o.sand ? 70 : 0));
      if (!k) {
        const p = c.at(a, 9);
        l.game.pg.scene('drive', { x: p[0], z: -p[1], heading: head + 90, model: 'quad-bike' });
        if (!(await near(l, p))) return false;
      } else {
        const p = c.at(a, o.sand ? 1.5 : -(o.out ?? k.out));
        if (o.sand) { const s = c.at(a, 2.4 + k.long * 0.5); l.put('player', s[0], s[1], head); await near(l, s); }
        l.game.putCraft(k.kind, design % k.designs, p[0], o.sand ? 0.4 : -6, -p[1], (head * Math.PI) / 180, !o.sand);
        if (!(await near(l, p))) return false;
      }
      on = id;
      if (o.seat !== false) c.seat();
      return true;
    } catch (e) { lost = true; throw e; } finally { coming = null; c.changed(false); }
  };
  return {
    all: CRAFT, go, get on() { return on; }, set design(n: number) { design = n; }, seaward,
    items: (): Items => {
      const k = CRAFT.find((x) => x.id === on), most = Math.max(...CRAFT.map((x) => x.designs));
      return [group('Ride', [
        row('You', coming ? `${CRAFT.find((x) => x.id === coming)?.name ?? 'The quad'} is coming: about ten seconds the first time` : lost ? 'It could not be brought in: load the page again' : c.seated() && on ? (k?.keys ?? 'W A S D to go, Space the brake, F to get off') : 'Flying'),
        buttons(...CRAFT.map((x) => button(x.name, () => { void go(x.id); }, { active: on === x.id && c.seated(), title: x.keys })), button('Quad', () => { void go('quad'); }, { active: on === 'quad' && c.seated(), title: 'On the sand above the wash' })),
        buttons(button('Jet ski on the sand', () => { void go('ski', { sand: true }); }, { title: 'Walk against its stern to push it down to the water by hand; F at its side gets on' }), button('Paddle canoe on the sand', () => { void go('paddle', { sand: true }); }), button('Canoe on the sand', () => { void go('canoe', { sand: true }); }),
          c.seated() && button('Back to flying', () => c.free())),
        select('Painting', String(design), Array.from({ length: most }, (_, i) => ({ value: String(i), label: `${i + 1}` })), (v) => { design = Number(v); }),
        note('Space, Shift, the mouse and a gamepad work as in the cars; F gets in and out. In the game 4 calls a quad, 5 a jet ski, 6 a canoe with a paddle, 7 one with an outboard, 8 the fishing boat.', { inline: true }),
        c.wakes === 0 && note('Wakes are off here.', { inline: true }),
      ], { key: 'shore-ride' })];
    },
  };
}
export type ShoreRide = ReturnType<typeof shoreRide>;
