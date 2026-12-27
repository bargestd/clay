// GENERATED from src/game/graphs/vehicle.horn-lights.graph.json by src/game/graph/compile.ts: do not edit. Rebuild: npm run graphs
// Horn and lamps: E sounds the horn, H turns the lamps on or off; getting in at night, the lamps come on.
import { V3, type Ctx, type GraphModule } from '../../graph/runtime';

let s_entered_vehicle: number = -1;

// node:hornKey (event.action)
function h_hornKey(c: Ctx): void {
  c.at("vehicle.horn-lights", "hornKey");
  // node:horn (vehicle.horn)
  c.at("vehicle.horn-lights", "horn");
  c.horn(c.see("vehicle.horn-lights", "horn.vehicle", c.playerVehicle()));
}

// node:lightsKey (event.action)
function h_lightsKey(c: Ctx): void {
  c.at("vehicle.horn-lights", "lightsKey");
  // node:set (vehicle.setLights)
  c.at("vehicle.horn-lights", "set");
  c.setVehicleLights(c.see("vehicle.horn-lights", "set.vehicle", c.playerVehicle()), c.see("vehicle.horn-lights", "set.on", !c.see("vehicle.horn-lights", "flip.a", c.vehicleLights(c.see("vehicle.horn-lights", "on.vehicle", c.playerVehicle())))));
}

// node:entered (event.vehicleEntered)
function h_entered(c: Ctx, a0: number): void {
  s_entered_vehicle = a0;
  c.at("vehicle.horn-lights", "entered");
  // node:dusk (vehicle.setLights)
  c.at("vehicle.horn-lights", "dusk");
  c.setVehicleLights(c.see("vehicle.horn-lights", "dusk.vehicle", s_entered_vehicle), c.see("vehicle.horn-lights", "dusk.on", c.isNight()));
}

export const graph: GraphModule = {
  id: "vehicle.horn-lights",
  on: [
    ["action", "horn:pressed", h_hornKey as (c: Ctx, ...a: number[]) => void],
    ["action", "lights:pressed", h_lightsKey as (c: Ctx, ...a: number[]) => void],
    ["vehicleEntered", "", h_entered as (c: Ctx, ...a: number[]) => void],
  ],
};
