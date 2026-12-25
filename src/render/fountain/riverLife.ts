// What is in a river besides its water (Kobina, 12 Nov 2026: "bed furniture like rocks, under water plants, even ones
// that grow out above the water or on top like water lily, fishes"): laid out in the river's worker (riverWorker.ts)
// from each river's settings (src/data/rivers.ts), seeded by its id, so a river looks the same every build.
//   - rocks: before the build, along the river (its nodes' widths and depths), some standing out of the water; they
//     are the fountain's rocks, so the water foams and wakes round them (vendor/river/build.ts);
//   - after the build, from its carved bed, its water's level and its flow: tape grass on the bed under the water
//     (Sea Life's), reeds or papyrus along the water's edge (wasm/accra-sea seamodels.rs), water lilies on slack shallow water, and
//     fish in groups where it is deep enough (Sea Life's tilapia, silver catfish, mudfish, its swimming).
// The plants are put in cells of CELL metres, a draw a kind a cell (src/render/fountain/riverLifeDraw.ts), so what is
// out of view or range is not drawn. Pure: no three.js, no DOM.
// All of that is Rust (wasm/accra-sea/src/river_life.rs, in TypeScript until 25 Dec 2026), the same to the bit
// (tools/sea/rivercheck.mjs): this file starts it, hands it the rivers and takes what it laid.
import init, { RiverLife as Kernel } from '../../wasm/sea/accra_sea.js';
import type { BuildOut } from './vendor/river/build';
import type { River, Rock, RiverWorld } from './vendor/river/model';
import { FISH, FISH_INDEX, PLANTS, PLANT_INDEX } from '../seaLife/species';
import type { GameRiverSettings } from '../../data/rivers';

/** a cell of plants (m; river_life.rs CELL) */
export const CELL = 128;
/** the plant kinds drawn: Sea Life's tape grass, then the rivers' own (seaLife/models.ts riverModels) */
export const LIFE_PLANTS = ['tapegrass', 'reeds', 'papyrus', 'lily', 'lilyFlower'] as const;
/** the fish kinds a river may have (Sea Life's FISH) */
export const LIFE_FISH = ['tilapia', 'catfish', 'mudfish'] as const;

export interface LifeCell { kind: number; x: number; z: number; inst: Float32Array }
export interface RiverLife { cells: LifeCell[]; fish: { sp: number; inst: Float32Array }[]; plants: number; groups: number }
/** the preset's: how far plants are drawn (m), the most plants and fish in all, the side of the fish's pictures (px) */
export interface LifeQuality { range: number; cap: number; fishCap: number; pictures: number }

let memory: WebAssembly.Memory | null = null, starting: Promise<void> | null = null;
/** the kernel, before `lifeOf` (`wasm`: for tools that run outside a page) */
export const riverLifeReady = (wasm?: BufferSource): Promise<void> => (starting ??= init(wasm ? { module_or_path: wasm } : undefined).then((m) => { memory = m.memory; }));

const hashId = (id: string) => { let h = 0x811c9dc5; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return h >>> 0; };
const settingsOf = (r: River) => r.settings as GameRiverSettings;
/** river_life.rs SET: what is hidden is 0 */
const setOf = (s: GameRiverSettings): number[] => { const on = (n: number | undefined, shown: boolean | undefined) => (shown === false ? 0 : n ?? 0); return [on(s.rocks, s.showRocks), s.rockSize, s.rockOut, on(s.weed, s.showWeed), s.weedSize,
  on(s.reeds, s.showReeds), s.reedKind === 'papyrus' ? 1 : s.reedKind === 'mixed' ? 2 : 0, s.reedSize, on(s.lilies, s.showLilies), s.lilyFlowers, on(s.fish, s.showFish), s.fishKind === 'mixed' ? -1 : Math.max(0, LIFE_FISH.indexOf(s.fishKind))]; };
const TAPE = PLANTS[PLANT_INDEX.tapegrass], WHO = Uint32Array.from(LIFE_FISH.map((id) => FISH_INDEX[id]));
/** the rivers' fish as life.rs reads a kind (FISH_ROW), what only the sea's own layout asks left at 0 */
const KINDS = Float64Array.from(LIFE_FISH.flatMap((id) => { const f = FISH[FISH_INDEX[id]]; return [...f.len, f.shoal, f.spacing, f.speed, ...f.wander, f.water, f.habit === 'bottom' ? 1 : f.habit === 'solitary' ? 2 : 0, ...f.depth, ...f.over, ...f.group,
  0, 0, 0, 0, f.surface ? 1 : 0, ...(f.leap ?? [0, 0])]; }));

/** the rivers of a world told to the kernel: their rocks with the world's own (the water reacts to them), and what lives in them once it is built. `free` it after */
export function lifeOf(w: RiverWorld): { rocks: Rock[]; life(b: BuildOut, q: LifeQuality): RiverLife; free(): void } {
  const rivers = w.rivers.filter((r) => r.nodes.length > 1);
  const k = new Kernel(Float64Array.from(rivers.flatMap((r) => r.nodes.flatMap((n) => [n.x, n.z, n.wl, n.wr, n.al ?? 0, n.ar ?? 0, n.depth]))), Uint32Array.from(rivers.map((r) => r.nodes.length)),
    Float64Array.from(rivers.flatMap((r) => setOf(settingsOf(r)))), Uint32Array.from(rivers.map((r) => hashId(r.id))));
  const a = k.rocks(), rocks = [...w.rocks];
  for (let o = 0; o < a.length; o += 6) rocks.push({ id: `${rivers[a[o]].id}-k${a[o + 1]}`, x: a[o + 2], z: a[o + 3], r: a[o + 4], h: a[o + 5] });
  return {
    rocks,
    life(b, q) {
      const g = b.grid, cells: LifeCell[] = [], fish: RiverLife['fish'] = [];
      k.lay(Float64Array.of(g.x0, g.z0, g.step, g.nx, g.nz), g.h, g.water, g.fx, g.fz, Float64Array.of(q.range, q.cap, q.fishCap), Float64Array.from([...TAPE.size, ...TAPE.colours]), KINDS, WHO);
      const h = k.heads(), at = k.inst();
      for (let o = 0; o < h.length; o += 5) {
        const inst = new Float32Array(memory!.buffer, at + h[o + 3] * 4, h[o + 4]).slice();
        if (h[o] < 0) fish.push({ sp: h[o + 1], inst }); else cells.push({ kind: h[o], x: h[o + 1], z: h[o + 2], inst });
      }
      return { cells, fish, plants: k.plants(), groups: k.groups() };
    },
    free: () => k.free(),
  };
}
