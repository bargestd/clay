// The storm drains' water as rivers of Kobina's fountain project (Kobina, 16 Nov 2026: "the storm drain, we have in
// the game should contain the river ... surface only, no fall, plunge pool detail, shore etc ... the storm drain comes
// with gutter water shader ... replace it with this. and make it milky brown with trash on the surface by default").
// A run of storm drain pieces that go on one into the next (an end left open where the next piece starts) is one
// river, so the water has no seam where the pieces meet. Its water lies where the drain's own section lays it (src/gen/
// drains.ts drainWaterLine), a little wider than the water each side so that its edge runs into the drain's sloped
// sides and its waterline is where the water meets the concrete. Its level is settled as water lies (settle() below):
// the drain's floor follows the terrain, and steps 2 to 4 m up and down in a few metres where the terrain holds the
// real channel's hollow (the Odaw past Kaneshie), which drew the water as a standing sheet across the drain. Settled,
// the water never rises downstream: it fills each pit to its downstream rim, stays under the drain's lower rim, and a
// rise of the floor into a culvert's mouth at the end does not hold it back. Surface only (vendor/river/build.ts SoloSettings): no
// channel carved, no shore, falls, rocks, plants or fish. Milky brown, slow, its trash by the drain's litter.
// Main thread, at load and on a drain's edit: its sections' heights (about 20 terrain samples a section, a section
// every 8 m or so); the rest is the river worker's.
import type { River, RiverNode } from '../render/fountain/vendor/river/model';
import type { SoloSettings } from '../render/fountain/vendor/river/build';
import { drainReach, drainWaterLine, type DrainWaterStation } from '../gen/drains';
import { indexed, partsOf } from '../gen/lines';
import type { TerrainSampler } from '../gen/terrainSampler';
import { RIVER_DEFAULTS, type GameRiverSettings } from './rivers';
import type { DrainLine } from './worldEdits';

/** how far past the water's edge the water's surface runs into the drain's side, each way (m: hidden in the concrete) */
const INTO_SIDE = 0.3;
/** stations closer than this to the one before are left out (m: two at one place make a kink in the river's curve) */
const MIN_GAP = 0.6;
/** how far under the lower of a drain's two rims its settled water stays at most (m) */
const FREEBOARD = 0.3;
/** how far from a chain's end the drain's floor may rise into what it ends at (a culvert's mouth, a wall) without
 *  holding its water back (m: the Odaw at the Kaneshie culvert rises 4.1 m in its last 2) */
const OUTLET = 30;
/** how steeply the settled water may fall or rise along the drain at most (m a metre): past a step in the drain's floor
 *  the water above it is let down under the floor (dry concrete at the step's head) rather than stand as a sheet */
const SLOPE = 0.15;

interface Held { st: DrainWaterStation; s: number; water: number }

/** the water's level along a chain of a drain's stations, settled as water lies: which way it runs (to the lower end,
 *  the first and last quarters' mean levels), its outlet the lowest level within OUTLET of that end (the floor's rise
 *  past it under the water), then from the outlet up: never lower than the drain lays it, never lower than the water
 *  below it, never higher than FREEBOARD under the lower rim; then no steeper than SLOPE either way (lowered only:
 *  under the floor where the floor steps). Three passes, O(stations) */
function settle(held: readonly Held[]): number[] {
  const n = held.length, lv = held.map((h) => h.st.level);
  const q = Math.max(1, Math.floor(n / 4)), mean = (a: number, b: number) => { let t = 0; for (let i = a; i < b; i++) t += lv[i]; return t / (b - a); };
  // (index i in the water's own order: from its head to its outlet)
  const down = mean(n - q, n) <= mean(0, q), at = (i: number) => (down ? i : n - 1 - i);
  let m = n - 1;
  for (let i = n - 1; i >= 0 && Math.abs(held[at(n - 1)].s - held[at(i)].s) <= OUTLET; i--) if (lv[at(i)] < lv[at(m)]) m = i;
  const w = new Array<number>(n);
  let below = lv[at(m)];
  for (let i = n - 1; i >= 0; i--) {
    const k = at(i), cap = held[k].st.lip - FREEBOARD;
    w[k] = i > m ? lv[at(m)] : Math.max(lv[k], Math.min(below, cap));
    below = w[k];
  }
  // (a fall: the water above it let down; a rise (a low rim held a reach's water under the reach below it): the water
  // below it let down)
  const ds = (i: number) => Math.abs(held[at(i + 1)].s - held[at(i)].s);
  for (let i = n - 2; i >= 0; i--) w[at(i)] = Math.min(w[at(i)], w[at(i + 1)] + SLOPE * ds(i));
  for (let i = 0; i + 1 < n; i++) w[at(i + 1)] = Math.min(w[at(i + 1)], w[at(i)] + SLOPE * ds(i));
  return w;
}

/** a storm drain's water: what it is as a river, under what its litter sets (its trash) */
export const DRAIN_WATER: Partial<GameRiverSettings> = {
  // (milky brown, slow, the floor not seen through it; no leaves, no light's web on a bed. The fountain's own "milky
  // brown" tint reads as pale sand in the city's light, whatever its milk and clarity (16 Nov 2026, four tried): its
  // "murky brown", milky coffee, is the colour)
  tint: 'murky', clarity: 1.2, milk: 0.6, flow: 0.45, foam: 0.35, rapids: 0, leaves: 0, caustics: 0, taper: 0.2,
  // (nothing of a natural river's: no rocks, plants, fish, falls or plume)
  rocks: 0, weed: 0, reeds: 0, lilies: 0, fish: 0, sea: 'off',
  showRocks: false, showWeed: false, showReeds: false, showLilies: false, showFish: false, showFalls: false, showPlume: false,
};
/** surface only: its rows 1.25 m apart (two of them the 2.5 m over which trash goes under at one reach's end and comes up
 *  at the next's), six vertices across (a drain's water is flat: its detail is the shader's), 200 m a piece of mesh,
 *  its trash in reaches of about 200 m */
const SOLO: SoloSettings = { solo: true, rowStep: 1.25, acrossN: 6, chunkRows: 160, trashSlice: 200 };

/** a drain's trash (the river's `trash`, 0 to 3: scattered, patches, drifting heaps) by how much litter it holds */
const trashOf = (litter: number | undefined): number => Math.min(3, Math.max(0, 4 * (litter ?? 0)));

/** the storm drains' water as surface-only rivers: one a run of pieces that go on one into the next */
export function drainRivers(lines: readonly DrainLine[], ground: Pick<TerrainSampler, 'heightAt'>): River[] {
  const pieces = lines.filter((l) => l.kind === 'storm' && !l.hidden && l.pts.length >= 2 && (l.water ?? 0) > 0.01).flatMap(partsOf);
  // (which piece goes on into which: an open end where an open start begins, within 3 m)
  const next = new Map<DrainLine, DrainLine>(), fed = new Set<DrainLine>();
  for (const a of pieces) {
    if (a.ends?.[1] !== 'open') continue;
    const [ex, ey] = a.pts[a.pts.length - 1];
    let best: DrainLine | null = null, bd = 3;
    for (const b of pieces) {
      if (b === a || b.ends?.[0] !== 'open' || fed.has(b)) continue;
      const d = Math.hypot(b.pts[0][0] - ex, b.pts[0][1] - ey);
      if (d < bd) { bd = d; best = b; }
    }
    if (best) { next.set(a, best); fed.add(best); }
  }
  const rivers: River[] = [], done = new Set<DrainLine>();
  for (const head of pieces) {
    if (fed.has(head) || done.has(head)) continue;
    const held: Held[] = [];
    let litter = 0, len = 0, last = head;
    for (let p: DrainLine | undefined = head; p && !done.has(p); p = next.get(p)) {
      done.add(p);
      last = p;
      const ip = indexed(p), plen = ip.at[ip.at.length - 1];
      litter += (p.litter ?? 0) * plen; len += plen;
      for (const st of drainWaterLine(ip, ground)) {
        const prev = held[held.length - 1], d = prev ? Math.hypot(st.x - prev.st.x, st.y - prev.st.y) : 0;
        if (prev && d < MIN_GAP) continue;
        held.push({ st, s: prev ? prev.s + d : 0, water: Math.max(0.05, p.water ?? 0.4) });
      }
    }
    if (held.length < 2) continue;
    const level = settle(held);
    const nodes: RiverNode[] = held.map(({ st, water }, i) => {
      // (its reach at the settled level, where the drain's sides slope; as the drain lays it where that is its own)
      const y = level[i], r = y > st.level + 0.01 ? drainReach(st.inner, y) : null;
      const wl = r ? r[0] : st.wl, wr = r ? r[1] : st.wr;
      // (its sides, which the water mirrors: from the water's edge each way out to the rim, the section's first and last
      // points)
      const [oL, zL] = st.inner[0], [oR, zR] = st.inner[st.inner.length - 1];
      const walls: [number, number, number, number, number, number] = [wl, zL - y, Math.max(0, oL - wl), wr, zR - y, Math.max(0, -oR - wr)];
      return { x: st.x, z: -st.y, wl: Math.max(0.3, wl + INTO_SIDE), wr: Math.max(0.3, wr + INTO_SIDE), depth: Math.max(0.05, water + y - st.level), y, walls };
    });
    // (what it carries piles up at its end where the water stops there: a culvert's mouth, a wall)
    const end = last.ends?.[1] ?? 'wall';
    const settings = { ...RIVER_DEFAULTS, ...DRAIN_WATER, levelMode: 'nodes', ...SOLO, trashEnd: end !== 'open', trash: trashOf(len > 0 ? litter / len : 0) } as unknown as GameRiverSettings;
    rivers.push({ id: `drain:${head.id}`, name: head.name ?? 'Storm drain', nodes, settings });
  }
  return rivers;
}
