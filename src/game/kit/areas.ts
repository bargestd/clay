// Areas that notice who comes in and goes out: drawn in the editor (src/editor/modules/triggers.tsx), kept in world.json
// `triggers`, looked at in Rust in the game's worker (wasm/accra-phys areas.rs) and heard by the graphs ("When someone
// enters an area", by the area's name). Two of one name are one area in two pieces to a graph.
import type { AreaCamera } from './cameras';

export interface TriggerRec {
  id: string; name: string;
  /** its outline, local metres (x east, y north) */
  ring: [number, number][];
  /** who it notices: the player, the game's people, its vehicles, the animals that were placed */
  who: { player: boolean; people: boolean; vehicles: boolean; animals?: boolean };
  /** from this far under the ground at its first corner to this far over it (m) */
  low: number; high: number;
  /** what it sets of the player's camera while they are in it (./cameras.ts) */
  camera?: AreaCamera;
  hidden?: boolean;
}
export const NEW_TRIGGER = { who: { player: true, people: false, vehicles: false }, low: -2, high: 6 };

/** as the worker takes them: who, low, high, a radius (0: an outline), how many corners, then each corner (three.js x, z) */
export function packAreas(list: readonly TriggerRec[], ground: (x: number, y: number) => number): { names: string[]; data: Float64Array } {
  const names: string[] = [], data: number[] = [];
  for (const a of list) {
    if (a.hidden || a.ring.length < 3) continue;
    const g = ground(...a.ring[0]);
    names.push(a.name);
    data.push((a.who.player ? 1 : 0) | (a.who.people ? 2 : 0) | (a.who.vehicles ? 4 : 0) | (a.who.animals ? 8 : 0), g + a.low, g + a.high, 0, a.ring.length);
    for (const [x, y] of a.ring) data.push(x, -y);
  }
  return { names, data: Float64Array.from(data) };
}
