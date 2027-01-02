// Adam's outfits on the street, a window at a time (Kobina, 6 Dec 2026: "all NPCs and characters should now come from
// [Adam]", "clothing MUST be [Adam] clothing", "we need to implement streaming and optimistic windowing for now").
//
// The street draws its people a draw a variant slot a level (life.ts `ped<level>_<slot>`), so what it costs a frame is
// the preset's slots (Quality.humanPeople), never the Wardrobe's size: the page holds that many outfits at a time, each
// one body in one outfit with its levels in the slot's geometries (assets.ts loadHumans). The simulation dresses new
// people only from slots marked live (wasm/accra-sim ped.rs dress_human). Every few seconds one slot is turned over:
// its next outfit (of the same age, sex and service, not in the window) is fetched first, then the slot stops dressing
// anyone new; once no one wears it (the snapshot's count, out.rs H_WEAR, taken under the table that stopped it:
// H_SLOT_VER), the next outfit is copied in and the slot is live again. No one is ever seen to change clothes, and
// nothing is fetched or copied on a frame except the slot being turned over's.
import { fetchOutfit, setHumanLevel, type HumanOutfit, type HumanSlots, type OutfitFiles } from './assets';
import { H, SLOT_F } from './layout';

/** the groups the slots are filled from, in order (slot k the k-th; a preset with fewer slots has the first of them):
 *  age (0 a child, 1 a teen, 2 grown, 3 older), a woman, the police. The grown first, as the street is mostly grown
 *  people; one police slot; then the older, a child, the teens; then more grown, so a busy street has more to vary */
const ORDER: readonly (readonly [number, boolean, boolean])[] = [
  [2, false, false], [2, true, false], [2, false, true], [2, false, false], [2, true, false], [3, true, false], [3, false, false], [0, true, false],
  [0, false, false], [1, true, false], [1, false, false], [2, true, false], [2, false, false], [2, true, false], [2, false, false], [3, true, false],
];
/** seconds between turning a slot over; how long a slot is kept before it may be; how long an emptying one waits for its
 *  last wearer before it gives up and is live again (someone standing for good) */
const TURN_S = 8, KEEP_S = 30, GIVE_UP_S = 120;

const SF_POLICE = 1, SF_BEACH = 2, SF_HAT = 4, SF_LOAD = 8, SF_DRESSY = 16, SF_SPORT = 32, SF_SKIRT = 64;

interface Slot {
  outfit: number;
  live: boolean;
  /** when its outfit came in (s) */
  since: number;
  /** emptying: the table's version that stopped it, when, and the outfit (fetched) that comes next */
  drainVer: number; drainAt: number;
  next: number; files: OutfitFiles | null;
  /** its next outfit being fetched */
  fetching: boolean;
}

export class OutfitWindow {
  private readonly slots: Slot[];
  private readonly table: Float32Array;
  private ver = 0;
  /** outfits put in so far */
  private filled = 0;
  private turnAt = 0;
  /** the outfits in the window or coming into it */
  private readonly held = new Set<number>();
  /** the outfits of each group (ORDER's key) */
  private readonly groups = new Map<string, number[]>();
  private post: ((ver: number, t: Float32Array) => void) | null = null;

  /** `frames`: frames of clips a skeleton has (people.json); `near`: the preset draws the near level */
  constructor(private readonly h: HumanSlots, private readonly root: string, private readonly frames: number, private readonly near: boolean) {
    this.slots = h.lods.map(() => ({ outfit: -1, live: false, since: 0, drainVer: 0, drainAt: 0, next: -1, files: null, fetching: false }));
    this.table = new Float32Array(this.slots.length * SLOT_F);
    h.meta.outfits.forEach((o, k) => {
      const key = this.keyOf(o);
      let g = this.groups.get(key);
      if (!g) this.groups.set(key, (g = []));
      g.push(k);
    });
  }

  private keyOf(o: HumanOutfit): string {
    const b = this.h.meta.bodies[o.body];
    return o.police ? 'police' : `${b.age}${b.female ? 'f' : 'm'}`;
  }

  /** One of the group's outfits not in the window, by how common each is (-1: none left). The beach's (worn at the
   *  beach only: ped.rs dress_human) one slot in eight at most, so the rest of the city is not left a slot short */
  private pick(key: string): number {
    const g = this.groups.get(key);
    if (!g) return -1;
    let beach = 0;
    for (const k of this.held) if (this.h.meta.outfits[k].beach) beach++;
    const ok = (k: number) => !this.held.has(k) && !(this.h.meta.outfits[k].beach && beach >= Math.max(1, this.slots.length >> 3));
    let tot = 0;
    for (const k of g) if (ok(k)) tot += Math.max(this.h.meta.outfits[k].weight, 0.01);
    if (tot <= 0) return -1;
    let r = Math.random() * tot;
    for (const k of g) {
      if (!ok(k)) continue;
      r -= Math.max(this.h.meta.outfits[k].weight, 0.01);
      if (r <= 0) return k;
    }
    return -1;
  }

  /** slot k's group: ORDER's, or the grown man's and woman's by turns where the pack has none of it */
  private groupOf(k: number): string {
    const [age, female, police] = ORDER[k % ORDER.length];
    const key = police ? 'police' : `${age}${female ? 'f' : 'm'}`;
    return this.groups.has(key) ? key : k % 2 ? '2f' : '2m';
  }

  private put(k: number, outfit: number, files: OutfitFiles): void {
    const o = this.h.meta.outfits[outfit], levels = this.h.lods[k];
    if (levels[0] && files.near) setHumanLevel(levels[0], files.near, o.lods[0]);
    // (Adam's LOD 0, for the nearest few: HumanSlots.close)
    if (levels[3] && files.close) setHumanLevel(levels[3], files.close, o.lods[3]);
    setHumanLevel(levels[1]!, files.rest, o.lods[1]);
    setHumanLevel(levels[2]!, files.rest, o.lods[2]);
    const s = this.slots[k];
    if (s.outfit >= 0) this.held.delete(s.outfit);
    s.outfit = outfit;
    this.filled++;
    this.held.add(outfit);
  }

  private row(k: number): void {
    const s = this.slots[k], t = this.table, at = k * SLOT_F;
    if (s.outfit < 0) { t.fill(0, at, at + SLOT_F); return; }
    const o = this.h.meta.outfits[s.outfit], b = this.h.meta.bodies[o.body];
    // (a civilian's cap is not worn yet: Adam's were fitted over its own hair, 6 cm over the bare crown, and are drawn
    // at the near level alone; the police's sit on the crown and are carried to the middle level, adam.py)
    const flags = (o.police ? SF_POLICE : 0) | (o.beach ? SF_BEACH : 0) | (o.hat && o.police ? SF_HAT : 0) | (o.load ? SF_LOAD : 0) | (o.dressy ? SF_DRESSY : 0) | (o.sport ? SF_SPORT : 0)
      // (a skirt or a dress: who wears one sits with the knees together, wasm/accra-sim sit.rs)
      | (/skirt|dress-/.test(o.kind) ? SF_SKIRT : 0);
    t[at] = s.live ? 1 : 0; t[at + 1] = b.age; t[at + 2] = b.female ? 1 : 0; t[at + 3] = b.walk; t[at + 4] = b.stride; t[at + 5] = b.skel * this.frames;
    t[at + 6] = o.shoe; t[at + 7] = flags; t[at + 8] = o.weight;
    for (let i = 0; i < 4; i++) { t[at + 9 + i] = o.palettes[i] ?? 0; t[at + 13 + i] = o.colours[i] ?? -1; }
    t[at + 17] = o.lift ?? 0;
  }

  private send(): void {
    this.ver++;
    for (let k = 0; k < this.slots.length; k++) this.row(k);
    this.post?.(this.ver, this.table.slice());
  }

  /** The window's first outfits, every slot's, fetched and put in (`now`: performance.now() in s). Resolves when all are
   *  in, so the simulation starts with them (attach). */
  async fill(now: number): Promise<void> {
    const picks = this.slots.map((_, k) => {
      let o = this.pick(this.groupOf(k));
      if (o < 0) o = this.pick(k % 2 ? '2f' : '2m');
      if (o >= 0) this.held.add(o);
      return o;
    });
    const files = await Promise.all(picks.map((o) => (o >= 0 ? fetchOutfit(this.root, this.h.meta.outfits[o], this.near, this.h.close) : null)));
    picks.forEach((o, k) => {
      const f = files[k];
      if (o < 0 || !f) return;
      this.put(k, o, f);
      this.slots[k].live = true;
      this.slots[k].since = now;
    });
    this.turnAt = now + TURN_S;
  }

  /** the table for the simulation, sent now and whenever it changes (a fresh copy each time: the caller may transfer it) */
  attach(post: (ver: number, t: Float32Array) => void): void {
    this.post = post;
    this.send();
  }

  /** Each snapshot (`f`, life.ts onSnap) at `now` (performance.now() in s): an emptied slot gets its next outfit;
   *  every TURN_S one more slot is turned over (up to one in eight at once): of those kept KEEP_S, the one held longest
   *  for the people wearing it, so a slot hardly worn turns over soon and a busy one in its time */
  snapshot(f: Float32Array, now: number): void {
    if (!this.post) return;
    const counted = f[H.slotVer];
    let changed = false, emptying = 0;
    for (let k = 0; k < this.slots.length; k++) {
      const s = this.slots[k];
      if (s.fetching) { emptying++; continue; }
      if (s.live || s.next < 0) continue;
      if (s.files && counted >= s.drainVer && f[H.wear + k] === 0) {
        this.put(k, s.next, s.files);
        Object.assign(s, { live: true, since: now, next: -1, files: null });
        changed = true;
      } else if (now - s.drainAt > GIVE_UP_S) {
        // (someone keeps it on: the slot is live again with what it has, and its next outfit goes back)
        this.held.delete(s.next);
        Object.assign(s, { live: true, since: now, next: -1, files: null });
        changed = true;
      } else emptying++;
    }
    if (now >= this.turnAt && emptying < Math.max(1, this.slots.length >> 3)) {
      this.turnAt = now + TURN_S;
      let best = -1, top = 0;
      for (let k = 0; k < this.slots.length; k++) {
        const s = this.slots[k];
        if (!s.live || s.fetching || s.outfit < 0 || now - s.since < KEEP_S) continue;
        const score = (now - s.since) / (1 + f[H.wear + k]);
        if (score > top) { top = score; best = k; }
      }
      if (best >= 0) this.turn(best, now);
    }
    if (changed) this.send();
  }

  /** slot k's next outfit fetched, then the slot stopped (its wearers walk on and away; snapshot() puts it in) */
  private turn(k: number, now: number): void {
    const s = this.slots[k], next = this.pick(this.groupOf(k));
    if (next < 0) { s.since = now; return; }
    this.held.add(next);
    s.fetching = true;
    fetchOutfit(this.root, this.h.meta.outfits[next], this.near, this.h.close).then((files) => {
      s.fetching = false;
      if (!s.live) return;
      Object.assign(s, { live: false, next, files, drainAt: performance.now() / 1000 });
      this.send();
      s.drainVer = this.ver;
    }, () => {
      s.fetching = false;
      this.held.delete(next);
      s.since = performance.now() / 1000;
    });
  }

  /** the slots as the game's physics takes them (src/game/game.ts): each one's skeleton, and those of grown men and of
   *  grown women out of uniform; made again when a slot's outfit has changed (`skelsVer`) */
  get skelsVer(): number { return this.filled; }
  bodies(): { skels: Uint8Array; men: number[]; women: number[] } {
    const skels = new Uint8Array(this.slots.length), men: number[] = [], women: number[] = [];
    this.slots.forEach((s, k) => {
      if (s.outfit < 0) return;
      const o = this.h.meta.outfits[s.outfit], b = this.h.meta.bodies[o.body];
      skels[k] = b.skel;
      // (`load` says an outfit may go with a load on the head, as every grown one of Adam's does: asked for here, both lists were empty and nobody was thrown off)
      if (b.age === 2 && !o.police && !o.beach) (b.female ? women : men).push(k);
    });
    return { skels, men, women };
  }

  /** what the window holds now (the bench and the look pages: src/npc/life.ts `outfits`) */
  get names(): string[] {
    return this.slots.map((s) => (s.outfit < 0 ? '' : `${this.h.meta.outfits[s.outfit].body}.${this.h.meta.outfits[s.outfit].kind}${s.live ? '' : ' (emptying)'}`));
  }
}
