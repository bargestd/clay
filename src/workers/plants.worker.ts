// The plants of a project's world, made ready for the vegetation (src/player/packs/plants.ts): the trees of somebody's own grown (Eden Tree,
// wasm/accra-trees), and each block's planted ones as the records the vegetation draws (wasm/accra-veg, the code the city's edits go
// through). All of it is Rust: here is only what is handed to it.
import initTrees, { grow_eden } from '../wasm/trees/accra_trees.js';
import { Container } from '../data/container';
import { applyPlantEdits, type BlockPlants } from '../gen/worldEditsPlants';
import type { VegChunk } from '../gen/vegetation';
import { fill as tables, plantsKit } from '../veg/dealTables';
import { grownAs, OWN_SLOTS, ownKey, type Measures, type OwnTree } from '../veg/own';
import { fill, flat } from '../veg/treeOpts';
import type { WorkerScope } from './protocol';

export type PlantsAsk =
  /** all the project's own trees, their indices moved up by `at` (Vegetation partVerts) */
  | { type: 'own'; id: number; trees: OwnTree[]; at: number[] }
  | { type: 'block'; id: number; key: number; centre: [number, number]; size: number; level: number; plants: BlockPlants };
export interface GrownTree extends Measures { id: string; slot: number; parts: ArrayBuffer; tris: number; ms: number }
export type PlantsSaid = { type: 'own'; id: number; grown: GrownTree[] } | { type: 'block'; id: number; key: number; chunk: VegChunk | null } | { type: 'failed'; id: number; what: string };

const scope = self as unknown as WorkerScope;
let trees: Promise<unknown> | null = null;
/** what each was grown from and what came of it: a change to one grows that one again (and those after it, whose places moved) */
const kept = new Map<string, { of: string; g: GrownTree; verts: number[] }>();
async function grow(list: OwnTree[], at0: number[]): Promise<GrownTree[]> {
  if (list.length) await (trees ??= initTrees());
  const { OWN_KINDS } = await import('../veg/ownKinds.gen'), at = [...at0], out: GrownTree[] = [];
  list.slice(0, OWN_SLOTS.length).forEach((t, i) => {
    const k = OWN_KINDS[t.like] ?? OWN_KINDS.neem, of = JSON.stringify([t.like, t.metres, t.opts, at, i]);
    let was = kept.get(t.id);
    if (was?.of !== of) {
      const t0 = performance.now(), b = grow_eden(flat(fill(structuredClone(t.opts))), t.metres, k.share, k.donor, k.block, Float32Array.from(k.hulls), Uint32Array.from(at));
      const parts = b.slice().buffer as ArrayBuffer, c = new Container(parts), m = c.meta as unknown as Measures & { tris: Record<string, number> };
      was = { of, verts: ['canopy', 'crownMid', 'crownFar', 'trunkMid', 'trunkFar'].map((p) => c.i16(`${p}_pos`).length / 4),
        g: { id: ownKey(t.id), slot: OWN_SLOTS[i], parts, height: m.height, trunk: m.trunk, centre: m.centre, radii: m.radii, tris: m.tris.canopy + m.tris.trunkMid, ms: performance.now() - t0 } };
      kept.set(t.id, was);
    }
    was.verts.forEach((n, p) => { at[p] += n; });
    out.push(was.g);
  });
  for (const id of [...kept.keys()]) if (!list.some((t) => t.id === id)) kept.delete(id);
  return out;
}

let last: Promise<unknown> = Promise.resolve();
async function answer(m: PlantsAsk): Promise<void> {
  const kit = await plantsKit();
  if (m.type === 'own') {
    const grown = await grow(m.trees, m.at);
    for (const g of grown) grownAs.set(g.id, g);
    kit.kinds = tables(kit.p, grown.map((g) => ({ id: g.id, slot: g.slot, height: g.height })));
    scope.postMessage({ type: 'own', id: m.id, grown } satisfies PlantsSaid);
  } else {
    // (one whose tree was deleted stands as a neem, not as whatever the city would deal there)
    for (const p of m.plants.added ?? []) if (p.tree !== undefined && !kit.kinds.includes(p.tree)) p.tree = 'neem';
    const chunk = applyPlantEdits(kit, null, m.plants, m.key, m.centre, m.size, { heightAt: () => m.level });
    scope.postMessage({ type: 'block', id: m.id, key: m.key, chunk } satisfies PlantsSaid, chunk ? [chunk.inst.buffer, chunk.prm.buffer, chunk.cells.buffer] : []);
  }
}
// (one after another: a block is dealt with the trees as they are at its place in the line)
scope.onmessage = (e: MessageEvent) => { const m = e.data as PlantsAsk; last = last.then(() => answer(m)).catch((x: unknown) => scope.postMessage({ type: 'failed', id: m.id, what: String(x) } satisfies PlantsSaid)); };
