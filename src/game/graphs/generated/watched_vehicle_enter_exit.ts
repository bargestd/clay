// GENERATED from src/game/graphs/vehicle.enter-exit.graph.json by src/game/graph/compile.ts: do not edit. Rebuild: npm run graphs
// Getting in and out: F: out of the vehicle the player drives; on foot, into the nearest one within two and a half metres.
import { V3, type Ctx, type GraphModule } from '../../graph/runtime';

let s_out_ok: boolean = false;
let s_in_ok: boolean = false;

// node:use (event.action)
function h_use(c: Ctx): void {
  c.at("vehicle.enter-exit", "use");
  // node:which (flow.branch)
  c.at("vehicle.enter-exit", "which");
  if (c.see("vehicle.enter-exit", "which.condition", c.vehicleValid(c.see("vehicle.enter-exit", "isDriving.vehicle", c.playerVehicle())))) {
    // node:out (player.exitVehicle)
    c.at("vehicle.enter-exit", "out");
    s_out_ok = c.exitVehicle(false);
  } else {
    // node:in (player.enterVehicle)
    c.at("vehicle.enter-exit", "in");
    s_in_ok = c.enterVehicle(c.see("vehicle.enter-exit", "in.vehicle", c.nearestVehicle(2.5)), false);
  }
}

export const graph: GraphModule = {
  id: "vehicle.enter-exit",
  on: [
    ["action", "use:pressed", h_use as (c: Ctx, ...a: number[]) => void],
  ],
};
