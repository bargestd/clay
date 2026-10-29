// GENERATED from src/game/graphs/vehicle.horn-lights.graph.json by src/game/graph/compile.ts: do not edit. Rebuild: npm run graphs
// Horn and lamps: E sounds the horn, H turns the lamps on or off; getting in at night, the lamps come on.
import { V3, type Ctx, type GraphModule } from '../../graph/runtime';

let s_entered_vehicle: number = -1;

// node:hornKey (event.action)
function h_hornKey(c: Ctx): void {
  // node:horn (vehicle.horn)
  c.horn(c.playerVehicle());
}

// node:lightsKey (event.action)
function h_lightsKey(c: Ctx): void {
  // node:set (vehicle.setLights)
  c.setVehicleLights(c.playerVehicle(), !c.vehicleLights(c.playerVehicle()));
}

// node:entered (event.vehicleEntered)
function h_entered(c: Ctx, a0: number): void {
  s_entered_vehicle = a0;
  // node:dusk (vehicle.setLights)
  c.setVehicleLights(s_entered_vehicle, c.isNight());
}

export const graph: GraphModule = {
  id: "vehicle.horn-lights",
  on: [
    ["action", "horn:pressed", h_hornKey as (c: Ctx, ...a: number[]) => void],
    ["action", "lights:pressed", h_lightsKey as (c: Ctx, ...a: number[]) => void],
    ["vehicleEntered", "", h_entered as (c: Ctx, ...a: number[]) => void],
  ],
};
