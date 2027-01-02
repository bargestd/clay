// The game's craft and the page's (docs/research/water-play/PLAN.md, point 6): which of the placed ones the player may take (the physics is told
// of them all, a few numbers each: src/game/shared.ts `crafts`), which they have taken (it is not drawn where it lay: PlacedAssets.now) and where
// one they left lies from then on, for as long as the page is open: nothing of it is written into the world's edits. And the way of the physics'
// records to what draws them (src/render/water/driven.ts), which is made with the first of them.
//
// Cost: with no craft near nothing at all; a craft, her two records copied a frame. (TypeScript: glue between the page's own objects.)
import type { AssetPlace } from '../data/worldEdits';
import { drawnAsset } from '../render/assetGeo';
import { craftKind, isAfloat, underPlayer } from '../render/craft';
import type { PlacedAssets } from '../render/placedAssets';
import type { BoatRuns } from '../render/water/boatRuns';
import type { Driven, Whole } from '../render/water/driven';
import { BT, S, V } from './shared';

/** numbers a placed craft (wasm/accra-phys craft_ride.rs CRAFT_REC) */
const REC = 8;
export interface CraftOptions {
  /** the boats that go, made for this if they are not there yet; null: nothing is drawn on the water at all */
  runs: () => Promise<BoatRuns | null>;
  /** what draws the placed ones, once there is any */
  assets: () => PlacedAssets | null;
  /** the ground's height at x, y (north) */
  ground: (x: number, y: number) => number;
  /** the placements whose hull is holed: they are nobody's to ride */
  holed?: () => ReadonlySet<string>;
}

export class CraftLink {
  /** raised when the placed ones are others, or lie elsewhere */
  version = 0;
  /** how many models of vehicles come before the craft's kinds (vehicles.json); under 0: not known yet */
  first = -1;
  private readonly ids: string[] = [];
  private readonly nth = new Map<string, number>();
  private readonly taken = new Set<string>();
  /** whose each of the game's slots was */
  private readonly was = new Map<number, string>();
  private readonly left = new Map<string, { x: number; y: number; turn: number; water: number }>();
  private mine: Driven | null = null;
  private asked = false;
  /** those that lie near whose model is another under the player (the skis'), not asked for yet */
  private readonly near = new Set<string>();
  private joined: PlacedAssets | null = null;

  constructor(private readonly o: CraftOptions) {}

  /** the drawer of the placed ones is there: from now on it asks what is where */
  join(a: PlacedAssets): void {
    if (this.joined === a) return;
    this.joined = a;
    a.now = (l) => this.now(l);
    const then = a.onPlaced;
    a.onPlaced = () => { then?.(); this.version++; };
  }
  private now(list: AssetPlace[]): AssetPlace[] {
    if (!this.taken.size && !this.left.size) return list;
    return list.map((p) => { const l = this.left.get(p.id); return this.taken.has(p.id) ? { ...p, hidden: true } : l ? { ...p, x: l.x, y: l.y, turn: l.turn, abs: undefined } : p; });
  }

  /** all that can be ridden: her number here, kind, design, x, y, z, heading, the water in her. (Her own size: the physics has no other) */
  records(): Float64Array {
    const a = this.o.assets(), out: number[] = [], holed = this.o.holed?.();
    if (a) this.join(a);
    for (const p of a ? this.now([...a.placed]) : []) {
      const id = drawnAsset(p) ?? p.asset;
      if (p.hidden || !isAfloat(id) || p.boat || holed?.has(p.id) || p.scale.some((s) => Math.abs(s - 1) > 0.02)) continue;
      let k = this.nth.get(p.id);
      if (k === undefined) { this.nth.set(p.id, (k = this.ids.length)); this.ids.push(p.id); }
      // (her model's bow is at -x: assetGeo.ts placementMatrix)
      const s = Math.sin(p.turn), c = Math.cos(p.turn), of = Number(id.split('#')[1] ?? 0);
      if (underPlayer(id) !== id) this.near.add(id);
      out.push(k, craftKind(id)!, craftKind(id) === 0 ? Math.max(0, of - 18) : of, p.x, a!.restOf(p.id) ?? this.o.ground(p.x, p.y) + 0.05, -p.y, Math.atan2(-c, -s), this.left.get(p.id)?.water ?? 0);
    }
    if (out.length) this.ask();
    return Float64Array.from({ length: out.length - (out.length % REC) }, (_, k) => out[k]);
  }
  /** the nearest of a kind within `far` m of x, y (north) that may be taken */
  by(kind: number, x: number, y: number, far: number): boolean {
    const r = this.records();
    for (let o = 0; o < r.length; o += REC) if (r[o + 1] === kind && Math.hypot(r[o + 3] - x, -r[o + 5] - y) < far) return true;
    return false;
  }
  /** what a placed one is (wasm/accra-sea craft_table.rs), by her number here */
  kindOf(n: number): number { const p = this.o.assets()?.placed.find((a) => a.id === this.ids[n]); return (p && craftKind(drawnAsset(p) ?? p.asset)) ?? -1; }
  /** what draws the game's craft, made with the first there is to draw or to take; and the ski's finer model before one is taken (whoever took one sat
   *  on nothing for half a second) */
  private ask(): void {
    if (this.mine) { this.mine.warm(this.near); this.near.clear(); return; }
    if (this.asked) return;
    this.asked = true;
    void this.o.runs().then((r) => r?.crew() ?? null).then((d) => {
      this.mine = d;
      if (d) { d.flies = (slot) => this.joined?.flies.get(this.was.get(slot) ?? ''); d.warm(this.near); this.near.clear(); }
    }).catch((e: unknown) => console.error('the game\'s craft', e));
  }
  /** the player has her now */
  take(n: number, slot: number): void { const id = this.ids[n]; if (id) { this.taken.add(id); this.was.set(slot, id); this.o.assets()?.rebuild(); } }
  /** and has left her there */
  leave(n: number, x: number, z: number, heading: number, water: number): void {
    const id = this.ids[n];
    if (!id) return;
    this.taken.delete(id);
    for (const [slot, i] of this.was) if (i === id) this.was.delete(slot);
    this.left.set(id, { x, y: -z, turn: Math.atan2(-Math.cos(heading), -Math.sin(heading)), water });
    this.o.assets()?.rebuild();
  }

  /** a craft's record (src/game/draw.ts), from the physics' last two snapshots */
  put(p: Float32Array, po: number, c: Float32Array, co: number, f: number): void {
    if (this.mine) { if (this.first >= 0) this.mine.put(c[co + V.slot], c[co + V.model] - this.first, c[co + BT.design], p, po, c, co, f, c[S.time] - p[S.time], p[S.ox], p[S.oy], c[S.ox], c[S.oy], (c[co + V.flags] & BT.lent) !== 0); return; }
    this.ask();
  }
  end(): void { this.mine?.end(); }
  /** all of a craft at her leanest, for her shadow on the sand (src/game/shade.ts); null: not there yet */
  whole(slot: number): Whole | null { return this.mine?.whole(slot) ?? null; }
  /** none is drawn (the game is over) */
  get drawn(): Driven | null { return this.mine; }
}
