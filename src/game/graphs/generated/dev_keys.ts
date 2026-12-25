// GENERATED from src/game/graphs/dev.keys.graph.json by src/game/graph/compile.ts: do not edit. Rebuild: npm run graphs
// Dev keys: 1 and 2: a car or an okada in the kerb-side lane of the road nearest where the camera looks, facing along it the way nearest the camera's, and the player at its wheel. 4: a quad where the camera looks. 5 to 8: a jet ski, a canoe with a paddle, one with an outboard, the fishing boat, 16 m before the camera, on the water or the ground there. X: a shove along the view.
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
let s_lookQuad_hit: boolean = false;
const s_lookQuad_point = new V3();
const s_lookQuad_normal = new V3();
let s_quad_vehicle: number = -1;
let s_ontoQuad_ok: boolean = false;
let s_ski_vehicle: number = -1;
const t_before_v = new V3();
const t_eye_v = new V3();
const t_ahead_v = new V3();
let s_intoSki_ok: boolean = false;
let s_paddle_vehicle: number = -1;
let s_intoPaddle_ok: boolean = false;
let s_canoe_vehicle: number = -1;
let s_intoCanoe_ok: boolean = false;
let s_boat_vehicle: number = -1;
let s_intoBoat_ok: boolean = false;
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

// node:quadKey (event.action)
function h_quadKey(c: Ctx): void {
  // node:lookQuad (camera.trace)
  s_lookQuad_hit = c.cameraTrace(s_lookQuad_point, s_lookQuad_normal);
  // node:hitQuad (flow.branch)
  if (s_lookQuad_hit) {
    // node:quad (vehicle.spawn)
    s_quad_vehicle = c.spawnVehicle("quad-bike", s_lookQuad_point, c.heading(c.cameraForward(t_fwd_v)));
    // node:ontoQuad (player.enterVehicle)
    s_ontoQuad_ok = c.enterVehicle(s_quad_vehicle, true);
  }
}

// node:skiKey (event.action)
function h_skiKey(c: Ctx): void {
  // node:ski (vehicle.spawn)
  s_ski_vehicle = c.spawnVehicle("jet ski", c.v3add(t_before_v, c.cameraPosition(t_eye_v), c.v3scale(t_ahead_v, c.cameraForward(t_fwd_v), 16)), c.heading(c.cameraForward(t_fwd_v)));
  // node:intoSki (player.enterVehicle)
  s_intoSki_ok = c.enterVehicle(s_ski_vehicle, true);
}

// node:paddleKey (event.action)
function h_paddleKey(c: Ctx): void {
  // node:paddle (vehicle.spawn)
  s_paddle_vehicle = c.spawnVehicle("small canoe", c.v3add(t_before_v, c.cameraPosition(t_eye_v), c.v3scale(t_ahead_v, c.cameraForward(t_fwd_v), 16)), c.heading(c.cameraForward(t_fwd_v)));
  // node:intoPaddle (player.enterVehicle)
  s_intoPaddle_ok = c.enterVehicle(s_paddle_vehicle, true);
}

// node:canoeKey (event.action)
function h_canoeKey(c: Ctx): void {
  // node:canoe (vehicle.spawn)
  s_canoe_vehicle = c.spawnVehicle("canoe", c.v3add(t_before_v, c.cameraPosition(t_eye_v), c.v3scale(t_ahead_v, c.cameraForward(t_fwd_v), 16)), c.heading(c.cameraForward(t_fwd_v)));
  // node:intoCanoe (player.enterVehicle)
  s_intoCanoe_ok = c.enterVehicle(s_canoe_vehicle, true);
}

// node:boatKey (event.action)
function h_boatKey(c: Ctx): void {
  // node:boat (vehicle.spawn)
  s_boat_vehicle = c.spawnVehicle("fishing boat", c.v3add(t_before_v, c.cameraPosition(t_eye_v), c.v3scale(t_ahead_v, c.cameraForward(t_fwd_v), 16)), c.heading(c.cameraForward(t_fwd_v)));
  // node:intoBoat (player.enterVehicle)
  s_intoBoat_ok = c.enterVehicle(s_boat_vehicle, true);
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
    ["action", "spawnQuad:pressed", h_quadKey as (c: Ctx, ...a: number[]) => void],
    ["action", "spawnSki:pressed", h_skiKey as (c: Ctx, ...a: number[]) => void],
    ["action", "spawnPaddle:pressed", h_paddleKey as (c: Ctx, ...a: number[]) => void],
    ["action", "spawnCanoe:pressed", h_canoeKey as (c: Ctx, ...a: number[]) => void],
    ["action", "spawnBoat:pressed", h_boatKey as (c: Ctx, ...a: number[]) => void],
    ["action", "shove:pressed", h_shoveKey as (c: Ctx, ...a: number[]) => void],
  ],
};
