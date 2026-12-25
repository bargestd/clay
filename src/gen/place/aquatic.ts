// A fishing beach's layout (src/editor/modules/aquatic.tsx), in the place worker: canoes of the sizes a Ghanaian beach has drawn up on the
// sand with their bows down it, canoes and wooden boats at anchor off it, smokers, stalls and umbrellas behind, the catch in pans and heaps by
// some of them. Laid out in Rust (wasm/accra-sea fleet.rs), which asks here for the ground; this names what it says.
import init, { beachFleet } from '../../wasm/sea/accra_sea.js';
import type { AquaticRec, AssetPlace } from '../../data/worldEdits';
import type { TerrainSampler } from '../terrainSampler';

/** a craft by its kind (craft_table.rs), its designs from `at` on; and the rest, from 1024 (fleet.rs THINGS) */
const CRAFT: Record<number, [string, number]> = { 0: ['accra/canoe', 18], 5: ['accra/canoe-small', 0], 6: ['accra/canoe-large', 0], 7: ['accra/canoe-largest', 0] };
const THINGS = ['accra/fish-smoker', 'accra/table-stall', 'accra/polytank#2000', 'accra/umbrella#0', 'accra/umbrella#1', 'accra/monobloc', 'accra/handcart'], PADDLE = 7, CATCH = 8, ROW = 8;
/** which canoes a beach has, as the editor offers them */
export const FLEETS = ['mixed', 'big', 'small'] as const;

function nameOf(what: number): string {
  if (what >= 1024) { const k = (what - 1024) % 256; const which = (what - 1024) >> 8; return k === PADDLE ? `accra/paddle#${which}` : k === CATCH ? `accra/catch#${which}` : THINGS[k]; }
  const c = CRAFT[what >> 4];
  return c ? `${c[0]}#${c[1] + (what & 15)}` : 'accra/fishing-boat';
}

/** `wasm`: for tools that run outside a page */
export async function aquaticLayout(d: AquaticRec, t: Pick<TerrainSampler, 'heightAt'>, classAt: (x: number, y: number) => number | null, wasm?: BufferSource): Promise<AssetPlace[]> {
  await init(wasm ? { module_or_path: wasm } : undefined);
  const l = beachFleet(Float64Array.from(d.ring.flat()), Uint32Array.of(d.beached, d.afloat, d.boats ?? 0, d.smokers, d.umbrellas, Math.max(0, FLEETS.indexOf(d.fleet ?? 'mixed')), d.seed), {
    high: (x: number, y: number) => t.heightAt(x, y),
    water: (x: number, y: number) => { const g = classAt(x, y); return g !== null && (g & 15) === 9; },
  });
  return Array.from({ length: l.length / ROW }, (_, i) => {
    const [what, x, y, turn, sx, sy, sz, at] = l.subarray(i * ROW, i * ROW + ROW);
    return { id: `${d.id}~${i}`, asset: nameOf(what), x, y, dz: 0, turn, scale: [sx, sy, sz], zone: d.id, ...(Number.isFinite(at) ? { float: true, abs: at } : {}) } satisfies AssetPlace;
  });
}
