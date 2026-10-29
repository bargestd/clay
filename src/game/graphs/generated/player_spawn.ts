// GENERATED from src/game/graphs/player.spawn.graph.json by src/game/graph/compile.ts: do not edit. Rebuild: npm run graphs
// The player on foot: When the game starts, and on the dev key 3, the player stands at the edge of the road nearest where the camera looks, facing along it the way nearest the camera's; when the camera looks at nothing near (the sky, the far city), at the edge of the road nearest the camera itself.
import { V3, type Ctx, type GraphModule } from '../../graph/runtime';

let s_look_hit: boolean = false;
const s_look_point = new V3();
const s_look_normal = new V3();
let s_road_found: boolean = false;
const t_fwd_v = new V3();
const s_road_point = new V3();
let s_road_heading: number = 0;
let s_spawn_person: number = -1;
let s_roadNear_found: boolean = false;
const t_eye_v = new V3();
const s_roadNear_point = new V3();
let s_roadNear_heading: number = 0;
let s_spawnNear_person: number = -1;

// node:start (event.start)
function h_start(c: Ctx): void {
  // node:look (camera.trace)
  s_look_hit = c.cameraTrace(s_look_point, s_look_normal);
  // node:found (flow.branch)
  if (s_look_hit) {
    // node:road (world.road)
    s_road_found = c.nearestRoad(s_look_point, c.heading(c.cameraForward(t_fwd_v)), true, s_road_point);
    s_road_heading = c.roadHeading;
    // node:spawn (player.spawn)
    s_spawn_person = c.spawnPlayer(s_road_point, s_road_heading);
  } else {
    // node:roadNear (world.road)
    s_roadNear_found = c.nearestRoad(c.cameraPosition(t_eye_v), c.heading(c.cameraForward(t_fwd_v)), true, s_roadNear_point);
    s_roadNear_heading = c.roadHeading;
    // node:spawnNear (player.spawn)
    s_spawnNear_person = c.spawnPlayer(s_roadNear_point, s_roadNear_heading);
  }
}

// node:key (event.action)
function h_key(c: Ctx): void {
  // node:look (camera.trace)
  s_look_hit = c.cameraTrace(s_look_point, s_look_normal);
  // node:found (flow.branch)
  if (s_look_hit) {
    // node:road (world.road)
    s_road_found = c.nearestRoad(s_look_point, c.heading(c.cameraForward(t_fwd_v)), true, s_road_point);
    s_road_heading = c.roadHeading;
    // node:spawn (player.spawn)
    s_spawn_person = c.spawnPlayer(s_road_point, s_road_heading);
  } else {
    // node:roadNear (world.road)
    s_roadNear_found = c.nearestRoad(c.cameraPosition(t_eye_v), c.heading(c.cameraForward(t_fwd_v)), true, s_roadNear_point);
    s_roadNear_heading = c.roadHeading;
    // node:spawnNear (player.spawn)
    s_spawnNear_person = c.spawnPlayer(s_roadNear_point, s_roadNear_heading);
  }
}

export const graph: GraphModule = {
  id: "player.spawn",
  on: [
    ["start", "", h_start as (c: Ctx, ...a: number[]) => void],
    ["action", "spawnFoot:pressed", h_key as (c: Ctx, ...a: number[]) => void],
  ],
};
