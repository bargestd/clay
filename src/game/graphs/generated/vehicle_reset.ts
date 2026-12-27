// GENERATED from src/game/graphs/vehicle.reset.graph.json by src/game/graph/compile.ts: do not edit. Rebuild: npm run graphs
// Righting the vehicle: R puts the player's vehicle upright. On its side or roof for three seconds, it is righted by itself.
import { V3, type Ctx, type GraphModule } from '../../graph/runtime';

let v_upset: number = 0;

// node:key (event.action)
function h_key(c: Ctx): void {
  // node:reset (vehicle.reset)
  c.resetVehicle(c.playerVehicle());
}

// node:second (event.every)
function h_second(c: Ctx): void {
  // node:check (flow.branch)
  if (c.vehicleUpset(c.playerVehicle())) {
    // node:keep (var.set)
    v_upset = (v_upset + 1);
    // node:enough (flow.branch)
    if ((v_upset >= 3)) {
      // node:right (vehicle.reset)
      c.resetVehicle(c.playerVehicle());
      // node:zero (var.set)
      v_upset = 0;
      // node:say (hud.message)
      c.message("Righted", 2);
    }
  } else {
    // node:clear (var.set)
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
