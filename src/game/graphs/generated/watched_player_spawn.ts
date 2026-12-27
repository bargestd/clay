// GENERATED from src/game/graphs/player.spawn.graph.json by src/game/graph/compile.ts: do not edit. Rebuild: npm run graphs
// The player on foot: When the game starts, and on the dev key 3, the player stands at the edge of the road nearest where the camera looks, facing along it the way nearest the camera's; when the camera looks at nothing near (the sky, the far city), at the edge of the road nearest the camera itself. The first time, a bicycle stands at the kerb a step and a half ahead of them, facing the same way (one of the game's at random; F gets on).
import { V3, type Ctx, type GraphModule } from '../../graph/runtime';

let v_heading: number = 0;
let s_look_hit: boolean = false;
const s_look_point = new V3();
const s_look_normal = new V3();
let s_road_found: boolean = false;
const t_fwd_v = new V3();
const s_road_point = new V3();
let s_road_heading: number = 0;
let s_spawn_person: number = -1;
let st_once_done = false;
let s_bike_vehicle: number = -1;
const t_kerb_v = new V3();
const t_me_v = new V3();
const t_step_v = new V3();
let s_roadNear_found: boolean = false;
const t_eye_v = new V3();
const s_roadNear_point = new V3();
let s_roadNear_heading: number = 0;
let s_spawnNear_person: number = -1;

// node:start (event.start)
function h_start(c: Ctx): void {
  c.at("player.spawn", "start");
  // node:look (camera.trace)
  c.at("player.spawn", "look");
  s_look_hit = c.cameraTrace(s_look_point, s_look_normal);
  // node:found (flow.branch)
  c.at("player.spawn", "found");
  if (c.see("player.spawn", "found.condition", s_look_hit)) {
    // node:road (world.road)
    c.at("player.spawn", "road");
    s_road_found = c.nearestRoad(c.see("player.spawn", "road.at", s_look_point), c.see("player.spawn", "road.heading", c.heading(c.see("player.spawn", "facing.v", c.cameraForward(t_fwd_v)))), true, s_road_point);
    s_road_heading = c.roadHeading;
    // node:spawn (player.spawn)
    c.at("player.spawn", "spawn");
    s_spawn_person = c.spawnPlayer(c.see("player.spawn", "spawn.at", s_road_point), c.see("player.spawn", "spawn.heading", s_road_heading));
    // node:keep (var.set)
    c.at("player.spawn", "keep");
    v_heading = c.see("player.spawn", "keep.value", s_road_heading);
    // node:once (flow.doOnce)
    c.at("player.spawn", "once");
    if (!st_once_done) {
      st_once_done = true;
      // node:bike (vehicle.spawn)
      c.at("player.spawn", "bike");
      s_bike_vehicle = c.spawnVehicle("bicycle", c.see("player.spawn", "bike.at", c.v3add(t_kerb_v, c.see("player.spawn", "kerb.a", c.playerPosition(t_me_v)), c.see("player.spawn", "kerb.b", c.along(t_step_v, c.see("player.spawn", "step.heading", v_heading), 1.6, 0.25)))), c.see("player.spawn", "bike.heading", v_heading));
    }
  } else {
    // node:roadNear (world.road)
    c.at("player.spawn", "roadNear");
    s_roadNear_found = c.nearestRoad(c.see("player.spawn", "roadNear.at", c.cameraPosition(t_eye_v)), c.see("player.spawn", "roadNear.heading", c.heading(c.see("player.spawn", "facing.v", c.cameraForward(t_fwd_v)))), true, s_roadNear_point);
    s_roadNear_heading = c.roadHeading;
    // node:spawnNear (player.spawn)
    c.at("player.spawn", "spawnNear");
    s_spawnNear_person = c.spawnPlayer(c.see("player.spawn", "spawnNear.at", s_roadNear_point), c.see("player.spawn", "spawnNear.heading", s_roadNear_heading));
    // node:keepNear (var.set)
    c.at("player.spawn", "keepNear");
    v_heading = c.see("player.spawn", "keepNear.value", s_roadNear_heading);
    // node:once (flow.doOnce)
    c.at("player.spawn", "once");
    if (!st_once_done) {
      st_once_done = true;
      // node:bike (vehicle.spawn)
      c.at("player.spawn", "bike");
      s_bike_vehicle = c.spawnVehicle("bicycle", c.see("player.spawn", "bike.at", c.v3add(t_kerb_v, c.see("player.spawn", "kerb.a", c.playerPosition(t_me_v)), c.see("player.spawn", "kerb.b", c.along(t_step_v, c.see("player.spawn", "step.heading", v_heading), 1.6, 0.25)))), c.see("player.spawn", "bike.heading", v_heading));
    }
  }
}

// node:key (event.action)
function h_key(c: Ctx): void {
  c.at("player.spawn", "key");
  // node:look (camera.trace)
  c.at("player.spawn", "look");
  s_look_hit = c.cameraTrace(s_look_point, s_look_normal);
  // node:found (flow.branch)
  c.at("player.spawn", "found");
  if (c.see("player.spawn", "found.condition", s_look_hit)) {
    // node:road (world.road)
    c.at("player.spawn", "road");
    s_road_found = c.nearestRoad(c.see("player.spawn", "road.at", s_look_point), c.see("player.spawn", "road.heading", c.heading(c.see("player.spawn", "facing.v", c.cameraForward(t_fwd_v)))), true, s_road_point);
    s_road_heading = c.roadHeading;
    // node:spawn (player.spawn)
    c.at("player.spawn", "spawn");
    s_spawn_person = c.spawnPlayer(c.see("player.spawn", "spawn.at", s_road_point), c.see("player.spawn", "spawn.heading", s_road_heading));
    // node:keep (var.set)
    c.at("player.spawn", "keep");
    v_heading = c.see("player.spawn", "keep.value", s_road_heading);
    // node:once (flow.doOnce)
    c.at("player.spawn", "once");
    if (!st_once_done) {
      st_once_done = true;
      // node:bike (vehicle.spawn)
      c.at("player.spawn", "bike");
      s_bike_vehicle = c.spawnVehicle("bicycle", c.see("player.spawn", "bike.at", c.v3add(t_kerb_v, c.see("player.spawn", "kerb.a", c.playerPosition(t_me_v)), c.see("player.spawn", "kerb.b", c.along(t_step_v, c.see("player.spawn", "step.heading", v_heading), 1.6, 0.25)))), c.see("player.spawn", "bike.heading", v_heading));
    }
  } else {
    // node:roadNear (world.road)
    c.at("player.spawn", "roadNear");
    s_roadNear_found = c.nearestRoad(c.see("player.spawn", "roadNear.at", c.cameraPosition(t_eye_v)), c.see("player.spawn", "roadNear.heading", c.heading(c.see("player.spawn", "facing.v", c.cameraForward(t_fwd_v)))), true, s_roadNear_point);
    s_roadNear_heading = c.roadHeading;
    // node:spawnNear (player.spawn)
    c.at("player.spawn", "spawnNear");
    s_spawnNear_person = c.spawnPlayer(c.see("player.spawn", "spawnNear.at", s_roadNear_point), c.see("player.spawn", "spawnNear.heading", s_roadNear_heading));
    // node:keepNear (var.set)
    c.at("player.spawn", "keepNear");
    v_heading = c.see("player.spawn", "keepNear.value", s_roadNear_heading);
    // node:once (flow.doOnce)
    c.at("player.spawn", "once");
    if (!st_once_done) {
      st_once_done = true;
      // node:bike (vehicle.spawn)
      c.at("player.spawn", "bike");
      s_bike_vehicle = c.spawnVehicle("bicycle", c.see("player.spawn", "bike.at", c.v3add(t_kerb_v, c.see("player.spawn", "kerb.a", c.playerPosition(t_me_v)), c.see("player.spawn", "kerb.b", c.along(t_step_v, c.see("player.spawn", "step.heading", v_heading), 1.6, 0.25)))), c.see("player.spawn", "bike.heading", v_heading));
    }
  }
}

export const graph: GraphModule = {
  id: "player.spawn",
  on: [
    ["start", "", h_start as (c: Ctx, ...a: number[]) => void],
    ["action", "spawnFoot:pressed", h_key as (c: Ctx, ...a: number[]) => void],
  ],
  vars: {
    heading: { get: () => v_heading, set: (v) => { v_heading = v as number; } },
  },
};
