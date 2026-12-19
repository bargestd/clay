// A telecom mast's fence (Kobina, 19 Dec 2026: "make the fences from our fences asset"): one of the game's own drawn
// fences (world.json `blocks[].walls.added`, WallLine.mast the mast's placement), a green chain-link one with barbed wire,
// filed under the mast in Layers. It moves, turns, hides, copies and goes with the mast as anything filed under another
// does, and is a fence like any other: its type, height, wire, gate and corners are set in its own Properties. It
// follows the mast's size (and its model's) while it still stands where it was first put round it.
//
// tools/masts/fences.py lays the same one round the city's masts (FENCE there: keep the two the same).
import type { EntityBase } from '@sculptor/core/types';
import { nextId, useEditor } from '@sculptor/state/store';
import { mastYard } from '../render/gameProps';
import { FENCE_GREEN, WALL_MAT, wallOpts, drawnWallOpts } from '../gen/wallStyles';
import { entity, shown } from './accra';
import { pickRs, turfReady } from './turfWasm';

type Pt = [number, number];
/** how far outside the compound's concrete it stands (m), its height, its gate */
const OUT = 0.09, H = 2.2, GATE = 1.2;

// (its corners, in the mast's frame and as they follow its size: wasm/accra-turf walls.rs mast_ring, mast_refit)
void turfReady();
const reach = (asset: string, scale: number): number => mastYard(asset) * scale + OUT;
const pairs = (q: Float64Array): Pt[] => Array.from({ length: q.length / 2 }, (_, i) => [q[2 * i], q[2 * i + 1]]);
/** the gate's place along it: the middle of the front */
const gateAt = (asset: string, scale: number): number => +(7 * reach(asset, scale)).toFixed(2);

const isFence = (e: EntityBase) => e.kind === 'wall' && e.data.drawn === true;
/** the fences filed under a mast (a child's `data.local` is about its own row's place, as walls.tsx keeps it) */
export const fencesOf = (mast: string): EntityBase[] => Object.values(useEditor.getState().entities).filter((e) => e.parentId === mast && isFence(e));

/** whether a placed asset is a mast with a compound */
export const hasCompound = (asset: string): boolean => mastYard(asset) > 0;

/** the fence of a mast (its row's id), not yet in the scene graph */
export function mastFence(mast: string, asset: string, scale: number): EntityBase {
  return entity({
    id: `dwall:${nextId('wall')}`, name: 'Mast fence', kind: 'wall', parentId: mast, position: [0, 0, 0],
    data: { drawn: true, local: pairs(pickRs()!.mast_ring(reach(asset, scale))), h: H, mat: WALL_MAT.chain, colour: FENCE_GREEN, surfaceLook: null,
      ...wallOpts(drawnWallOpts(WALL_MAT.chain), { rails: false, gate: GATE, gateAt: gateAt(asset, scale), barb: 3 }) },
  });
}

/** the mast's size or model changed: its fence follows where it still stood as it was first put round it. (An undo puts
 *  both back at once: the fence is then no longer as it was round the size undone, and is left) */
export function refitFence(e: EntityBase, prev: EntityBase): void {
  const a0 = String(prev.data.assetId), a1 = String(e.data.assetId), s0 = prev.scale[0], s1 = e.scale[0];
  if ((a0 === a1 && s0 === s1) || !hasCompound(a0) || !hasCompound(a1)) return;
  queueMicrotask(() => {
    for (const f of fencesOf(e.id)) {
      const local = pairs(pickRs()!.mast_refit(Float64Array.from((f.data.local as Pt[]).flat()), f.position[0], -f.position[2], f.rotation[1], reach(a0, s0), reach(a1, s1)));
      if (!local.length) continue;
      const gate = Math.abs(Number(f.data.gateAt) - gateAt(a0, s0)) < 0.05 ? { gateAt: gateAt(a1, s1) } : {};
      useEditor.getState().updateEntity(f.id, { data: { ...f.data, local, ...gate } });
    }
  });
}

/** the compound switched on or off, its fence with it (one step back for both) */
export function setCompound(e: EntityBase, mast: Record<string, unknown>, on: boolean): void {
  const s = useEditor.getState(), cur = s.entities[e.id];
  if (!cur) return;
  const old = fencesOf(e.id);
  const { yard: _, ...rest } = mast;
  s.pushHistory('Mast compound');
  useEditor.setState((st) => {
    const entities = { ...st.entities, [e.id]: { ...cur, data: { ...cur.data, mast: on ? rest : { ...rest, yard: false } } } };
    if (!on) for (const f of old) delete entities[f.id];
    else if (!old.length) { const f = mastFence(e.id, String(cur.data.assetId), cur.scale[0]); entities[f.id] = f; }
    return { entities, selectedIds: st.selectedIds.filter((id) => entities[id]) };
  });
}

/** a fence for a mast whose own was deleted */
export function addFence(e: EntityBase): void {
  if (!shown(e)) return;
  useEditor.getState().addEntity(mastFence(e.id, String(e.data.assetId), e.scale[0]), false, 'Add mast fence');
}
