// GENERATED from src/game/graphs/world.values.graph.json by src/game/graph/compile.ts: do not edit. Rebuild: npm run graphs
// The world's values: Set as the city loads, before and without the game: the AC units' fan speed (7.5 rad/s, 1.2 turns a second, Kobina's 12 Dec 2026 value). And how loud the flies over the skips buzz (0 silent .. 1). Change it on the node; with Live on it is set at once, and Save keeps it.
import { V3, type Ctx, type GraphModule } from '../../graph/runtime';

// node:load (event.load)
function h_load(c: Ctx): void {
  c.at("world.values", "load");
  // node:fans (param.set)
  c.at("world.values", "fans");
  c.setParam("acUnits.fanSpeed", 7.5);
  // node:flies (param.set)
  c.at("world.values", "flies");
  c.setParam("flies.volume", 0.35);
}

export const graph: GraphModule = {
  id: "world.values",
  on: [
    ["load", "", h_load as (c: Ctx, ...a: number[]) => void],
  ],
};
