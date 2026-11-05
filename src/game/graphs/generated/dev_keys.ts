// GENERATED from src/game/graphs/dev.keys.graph.json by src/game/graph/compile.ts: do not edit. Rebuild: npm run graphs
// Dev keys: 1 and 2: a car or an okada in the kerb-side lane of the road nearest where the camera looks, facing along it the way nearest the camera's, and the player at its wheel. X: a shove along the view.
import { V3, type Ctx, type GraphModule } from '../../graph/runtime';

let s_lookCar_hit: boolean = false;
const s_lookCar_point = new V3();
const s_lookCar_normal = new V3();
let s_roadCar_found: boolean = false;
const t_fwd_v = new V3();
const s_roadCar_point = new V3();
let s_roadCar_heading: number = 0;
let s_car_vehicle: number = -1;
let s_intoCar_ok: boolean = false;
let s_lookBike_hit: boolean = false;
const s_lookBike_point = new V3();
const s_lookBike_normal = new V3();
let s_roadBike_found: boolean = false;
const s_roadBike_point = new V3();
let s_roadBike_heading: number = 0;
let s_bike_vehicle: number = -1;
let s_ontoBike_ok: boolean = false;
const t_push_v = new V3();
const t_lean_v = new V3();

// node:carKey (event.action)
function h_carKey(c: Ctx): void {
  // node:lookCar (camera.trace)
  s_lookCar_hit = c.cameraTrace(s_lookCar_point, s_lookCar_normal);
  // node:hitCar (flow.branch)
  if (s_lookCar_hit) {
    // node:roadCar (world.road)
    s_roadCar_found = c.nearestRoad(s_lookCar_point, c.heading(c.cameraForward(t_fwd_v)), false, s_roadCar_point);
    s_roadCar_heading = c.roadHeading;
    // node:car (vehicle.spawn)
    s_car_vehicle = c.spawnVehicle("sedan", s_roadCar_point, s_roadCar_heading);
    // node:intoCar (player.enterVehicle)
    s_intoCar_ok = c.enterVehicle(s_car_vehicle, true);
  }
}

// node:bikeKey (event.action)
function h_bikeKey(c: Ctx): void {
  // node:lookBike (camera.trace)
  s_lookBike_hit = c.cameraTrace(s_lookBike_point, s_lookBike_normal);
  // node:hitBike (flow.branch)
  if (s_lookBike_hit) {
    // node:roadBike (world.road)
    s_roadBike_found = c.nearestRoad(s_lookBike_point, c.heading(c.cameraForward(t_fwd_v)), false, s_roadBike_point);
    s_roadBike_heading = c.roadHeading;
    // node:bike (vehicle.spawn)
    s_bike_vehicle = c.spawnVehicle("moto", s_roadBike_point, s_roadBike_heading);
    // node:ontoBike (player.enterVehicle)
    s_ontoBike_ok = c.enterVehicle(s_bike_vehicle, true);
  }
}

// node:shoveKey (event.action)
function h_shoveKey(c: Ctx): void {
  // node:shove (person.knock)
  c.knock(c.playerPerson(), c.v3scale(t_push_v, c.cameraForward(t_fwd_v), 160), c.v3scale(t_lean_v, c.cameraForward(t_fwd_v), 1.5));
}

export const graph: GraphModule = {
  id: "dev.keys",
  on: [
    ["action", "spawnCar:pressed", h_carKey as (c: Ctx, ...a: number[]) => void],
    ["action", "spawnBike:pressed", h_bikeKey as (c: Ctx, ...a: number[]) => void],
    ["action", "shove:pressed", h_shoveKey as (c: Ctx, ...a: number[]) => void],
  ],
};
