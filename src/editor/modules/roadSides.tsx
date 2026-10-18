// What the worker made of a drawn road's sides (Kobina, 16 Oct 2026: a Right & Left, a Right and a Left group of
// curb, footway, drain and plants, set and ordered: their bands are src/editor/panels/roadSides.tsx). The model and the
// heights are src/roads/sides.ts; the worker lays the sides out (src/roads/sideMeshes.ts) and hands back the drains and
// trees, which are written here into the world edits: the drains as the drawn ones are (src/editor/lines.ts), the trees
// as Place Plant's (a block's placed plants, ids road:...), so the trees are the ones the city's plants are.
import { host } from '../host';
import { regenBlock } from '../regen';
import { linesChanged, roadDrains } from '../lines';
import type { PlantEdit } from '../../data/worldEdits';
import type { SidesResult } from '../../roads/sideMeshes';

// ------------------------------------------------------------------ what the worker made of the sides
const blockOf = (x: number, y: number): string | null => {
  const f = host().frame;
  const ci = Math.floor((x - f.detail[0]) / f.chunk), cj = Math.floor((y - f.detail[1]) / f.chunk);
  return ci >= 0 && cj >= 0 && ci < f.chunksX && cj < f.chunksY ? `${ci},${cj}` : null;
};
const isRoadTree = (a: PlantEdit) => !!a.id?.startsWith('road:');

/** the drains and trees of the roads' sides, as the worker laid them out (every build): into the world edits, and the
 *  chunks they changed built again */
export function applyRoadSides(r: SidesResult): void {
  // the drains: every road's (as the drawn drains are)
  const next = new Map(r.drains.map((d) => [d.id, d]));
  if (next.size !== roadDrains.size || [...next].some(([k, d]) => JSON.stringify(roadDrains.get(k)) !== JSON.stringify(d))) {
    roadDrains.clear();
    for (const [k, d] of next) roadDrains.set(k, d);
    linesChanged();
  }
  // the trees: placed plants in their blocks, every road tree there replaced by the new ones
  const want = new Map<string, PlantEdit[]>();
  for (const t of r.trees) {
    const key = blockOf(t.x, t.y);
    if (!key) continue;
    let l = want.get(key);
    if (!l) want.set(key, (l = []));
    l.push({ id: t.id, x: t.x, y: t.y, sp: t.sp, k: t.k, w: 4, h: 1, tone: t.tone });
  }
  const blocks = host().worldEdits.data.blocks, touched: string[] = [];
  const keys = new Set([...want.keys(), ...Object.keys(blocks).filter((k) => blocks[k].plants?.added?.some(isRoadTree))]);
  for (const key of keys) {
    const b = blocks[key], added = b?.plants?.added ?? [], now = (want.get(key) ?? []).sort((a, c) => a.id!.localeCompare(c.id!));
    const old = added.filter(isRoadTree);
    if (JSON.stringify(old) === JSON.stringify(now)) continue;
    const bb = (blocks[key] ??= {}), pe = (bb.plants ??= {});
    pe.added = [...added.filter((a) => !isRoadTree(a)), ...now].sort((a, c) => (a.id ?? '').localeCompare(c.id ?? ''));
    if (!pe.added.length) delete pe.added;
    if (!Object.keys(pe).length) delete bb.plants;
    if (!Object.keys(bb).length) delete blocks[key];
    touched.push(key);
  }
  for (const k of touched) regenBlock(k, ['veg']);
}
