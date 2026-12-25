// The sea life everywhere under the water, not only in the editor's areas (Kobina, 20 Oct 2026: "random sea weed and
// under water rock formations", sharks chasing shoals "in random places"), in the place worker. Nothing is stored: each
// cell's rock, plants and fish are derived from seeded rules as the camera comes near, the same every time.
// The bed is laid out as habitats, the Gulf of Guinea's: wide stretches of bare rippled sand; seagrass (inland, tape
// grass) in meadows with soft edges (a field some tens of metres across); and rocky reefs, patches of outcrops, ledges
// and boulders where the reef field runs high (a lone pile of boulders now and then on the sand), the plants crowding
// onto their tops and round their feet (sea fans, whips, sponges, sargassum) and thinning to nothing a few metres off.
// Rock formations by 32 m cells of their own (cheap, a few each: drawn further than the plants, as landmarks); plants by
// 32 m cells, which read their neighbours' rock; fish by 128 m cells (their groups roam; the reef fish by the rock).
// The window of cells round the camera is made nearest first within a time budget an ask, and ahead of it along its way
// (where it will be in a few seconds: the prefetch, so a moving camera finds its cells made); cells far behind both are
// dropped, with a margin so a camera going back and forth does not make them again and again, and the caches are bounded.
// Cost a frame on the page: none (the page asks as the camera moves).
//
// All of that is Rust (wasm/accra-sea/src/life.rs, in TypeScript until 24 Dec 2026), the same to the bit
// (tools/sea/lifecheck.mjs), with the areas and the choice of what is drawn (seaLife.ts). This file starts that kernel,
// tells it the kinds' numbers (species.ts, seaKinds.ts) and answers what it asks: the ground's height and the water at a
// place, which are other kernels' and this worker's own.
import init, { Life, life_meadow, life_reef } from '../../wasm/sea/accra_sea.js';
import type { TerrainSampler } from '../terrainSampler';
import type { WaterAt } from '../../render/assetGeo';
import { BAIT, FISH, FISH_FADE, FISH_INDEX, FISH_PX, FORMATION_HEIGHT, FORMATION_LODS, LOD_SHARE, LOOSE, PLANTS, PLANT_FADE, PLANT_INDEX, PLANT_LODS, PREDATORS, REACH, SIZE_FADE, SIZE_LODS, SURGE, THIN_END } from '../../render/seaLife/species';
import { formationTops } from '../../render/seaLife/models';
import { asMade, FISH_SET, PLANT_SET, type KindSet } from './seaKinds';

const FORMS = ['outcrop', 'ledge', 'boulders'] as const;
/** how likely a group of each species is in a 128 m cell where it can live (FISH's order) */
const GROUP_P: Record<string, number> = { sardinella: 0.9, pandora: 0.6, trigger: 0.45, tilapia: 0.9, maderensis: 0.7, mackerel: 0.5, tuna: 0.25, snapper: 0.6, catfish: 0.8, mudfish: 0.7, white: 0.07, hammerhead: 0.1, marlin: 0.06,
  anchovy: 0.5, bonga: 0.55, horsemackerel: 0.4, jack: 0.3, skipjack: 0.2, barracuda: 0.3, cutlassfish: 0.3, croaker: 0.45, spanishmackerel: 0.25, dolphinfish: 0.15, mullet: 0.7, grouper: 0.35, grunt: 0.5, amberjack: 0.2,
  halfbeak: 0.4, porcupine: 0.25, parrotfish: 0.45, chromis: 0.6 };
/** the reef's fish: their groups by a formation when the cell has one */
const BY_ROCK = ['pandora', 'trigger', 'snapper', 'grouper', 'amberjack', 'porcupine', 'parrotfish', 'chromis'];
/** a predator's rose through its bait: how far out it turns (m), and its speed through the ball (m/s) */
const ROSE: Record<string, [number, number]> = { white: [14, 5.5], hammerhead: [12, 4.5], marlin: [16, 7], tuna: [9, 7.5] };

/** the kinds' numbers now, as the kernel reads them (life.rs PLANT_ROW, FISH_ROW, SET_ROW) */
const plantRows = () => Float64Array.from(PLANTS.flatMap((p, k) => [...p.depth, ...p.size, p.rock, p.sway, p.water, p.formation ? 1 : 0, p.ambient, REACH[k], FORMATION_HEIGHT[p.id] ?? 0.4,
  p.id === 'seafan' ? 1 : 0, p.colours.length, ...Array.from({ length: 6 }, (_, c) => p.colours[c] ?? 0), LOOSE[k] ? 1 : 0]));
const fishRows = () => Float64Array.from(FISH.flatMap((f) => [...f.len, f.shoal, f.spacing, f.speed, ...f.wander, f.water, f.habit === 'bottom' ? 1 : f.habit === 'solitary' ? 2 : 0, ...f.depth, ...f.over, ...f.group,
  GROUP_P[f.id] ?? 0, BY_ROCK.includes(f.id) ? 1 : 0, ...(ROSE[f.id] ?? [0, 0]), f.surface ? 1 : 0, ...(f.leap ?? [0, 0])]));
const setRows = (s: readonly (KindSet | null)[]) => Float64Array.from(s.flatMap((k) => (k ? [1, k.many, k.size, k.depth ? 1 : 0, k.colour ? 1 : 0] : [0, 1, 1, 0, 0])));

let kernel: Life | null = null;
let memory: WebAssembly.Memory | null = null;
let starting: Promise<void> | null = null;
/** the kernel, before any of the calls here and in seaLife.ts (`wasm`: for tools that run outside a page) */
export function seaLifeReady(wasm?: BufferSource): Promise<void> {
  return (starting ??= (async () => {
    memory = (await init(wasm ? { module_or_path: wasm } : undefined)).memory;
    const [p, f] = asMade(() => [plantRows(), fishRows()]);
    kernel = new Life(p, f, Uint32Array.from([...FORMS.map((id) => PLANT_INDEX[id]), ...PREDATORS.map((id) => FISH_INDEX[id]), ...BAIT.map((id) => FISH_INDEX[id])]), Float64Array.from(SURGE),
      Float64Array.from([...LOD_SHARE, PLANT_LODS[0], PLANT_LODS[1], PLANT_FADE, ...FORMATION_LODS, THIN_END, ...SIZE_LODS.flat(), SIZE_FADE, ...FISH_PX, FISH_FADE]));
    seaLifeTold();
  })());
}
/** the kernel told the kinds' numbers as they are now (seaKinds.ts): every cell made is forgotten */
export function seaLifeTold(): void { kernel!.kinds(plantRows(), fishRows(), setRows(PLANT_SET), setRows(FISH_SET)); }

/** the tops of the formations as the kernel has them: each is known once its model is made */
const toldTops: (Float32Array | null)[] = FORMS.map(() => null);
/** the kernel, ready to lay things out */
export function seaLifeKernel(): Life {
  const t = formationTops();
  FORMS.forEach((id, k) => { const h = t[id].h; if (h !== toldTops[k]) { toldTops[k] = h; kernel!.tops(k, h); } });
  return kernel!;
}
export const seaLifeMemory = (): ArrayBuffer => memory!.buffer;

/** what the kernel asks while it lays something out: the ground's height, the water's surface (not a number: none) and which water that is */
const ENV = {
  t: null as TerrainSampler | null, w: undefined as WaterAt | undefined, kind: 0,
  height(x: number, y: number): number { return this.t!.heightAt(x, y); },
  water(x: number, y: number): number { const w = this.w!(x, y); if (!w) return NaN; this.kind = w.kind; return w.level; },
};
export function seaLifeEnv(t: TerrainSampler | null, w: WaterAt | undefined): typeof ENV { ENV.t = t; ENV.w = w; return ENV; }

/** forget every cell (the ground or the water changed: the editor's sculpting, sea bed, classes) */
export function seaAmbientReset(): void { kernel?.reset(); }

/** the habitat fields at a point (x, y north), for the look-dev tools: the reef's (0..1) and the meadows' (0..1) */
export function seaHabitat(x: number, y: number): { reef: number; meadow: number } { return { reef: life_reef(x, y), meadow: life_meadow(x, y) }; }
