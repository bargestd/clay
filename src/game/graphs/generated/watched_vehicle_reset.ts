// GENERATED from src/game/graphs/vehicle.reset.graph.json by src/game/graph/compile.ts: do not edit. Rebuild: npm run graphs
// Righting the vehicle: R puts the player's vehicle upright. On its side or roof for three seconds, it is righted by itself.
import { V3, type Ctx, type GraphModule } from '../../graph/runtime';

let v_upset: number = 0;

// node:key (event.action)
function h_key(c: Ctx): void {
  c.at("vehicle.reset", "key");
  // node:reset (vehicle.reset)
  c.at("vehicle.reset", "reset");
  c.resetVehicle(c.see("vehicle.reset", "reset.vehicle", c.playerVehicle()));
}

// node:second (event.every)
function h_second(c: Ctx): void {
  c.at("vehicle.reset", "second");
  // node:check (flow.branch)
  c.at("vehicle.reset", "check");
  if (c.see("vehicle.reset", "check.condition", c.vehicleUpset(c.see("vehicle.reset", "isUpset.vehicle", c.playerVehicle())))) {
    // node:keep (var.set)
    c.at("vehicle.reset", "keep");
    v_upset = c.see("vehicle.reset", "keep.value", (c.see("vehicle.reset", "plus.a", v_upset) + 1));
    // node:enough (flow.branch)
    c.at("vehicle.reset", "enough");
    if (c.see("vehicle.reset", "enough.condition", (c.see("vehicle.reset", "long.a", v_upset) >= 3))) {
      // node:right (vehicle.reset)
      c.at("vehicle.reset", "right");
      c.resetVehicle(c.see("vehicle.reset", "right.vehicle", c.playerVehicle()));
      // node:zero (var.set)
      c.at("vehicle.reset", "zero");
      v_upset = 0;
      // node:say (hud.message)
      c.at("vehicle.reset", "say");
      c.message("Righted", 2);
    }
  } else {
    // node:clear (var.set)
    c.at("vehicle.reset", "clear");
    v_upset = 0;
  }
}

export const graph: GraphModule = {
  id: "vehicle.reset",
  on: [
    ["action", "reset:pressed", h_key as (c: Ctx, ...a: number[]) => void],
    ["every", "1", h_second as (c: Ctx, ...a: number[]) => void],
  ],
  vars: {
    upset: { get: () => v_upset, set: (v) => { v_upset = v as number; } },
  },
};
