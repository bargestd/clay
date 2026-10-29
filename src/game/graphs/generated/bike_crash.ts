// GENERATED from src/game/graphs/bike.crash.graph.json by src/game/graph/compile.ts: do not edit. Rebuild: npm run graphs
// Thrown off the okada: When the player's motorbike hits something hard (its speed along the ground jolts by more than 3.5 m/s in a step), or goes over, the rider is thrown off and falls as a ragdoll.
import { V3, type Ctx, type GraphModule } from '../../graph/runtime';

let s_hit_vehicle: number = -1;
const s_hit_at = new V3();
let s_hit_jolt: number = 0;
const t_push_v = new V3();
const t_vel_v = new V3();
const t_carry_v = new V3();
const t_fallPush_v = new V3();
const t_fallVel_v = new V3();

// node:hit (event.vehicleHit)
function h_hit(c: Ctx, a0: number, a1: number, a2: number, a3: number, a4: number, a5: number, a6: number): void {
  s_hit_vehicle = a0;
  s_hit_at.set(a3, a4, a5);
  s_hit_jolt = a6;
  // node:thrown (flow.branch)
  if (((c.vehicleIsBike(s_hit_vehicle) && (s_hit_vehicle >= 0 && s_hit_vehicle === c.playerVehicle())) && (s_hit_jolt > 3.5))) {
    // node:throw (person.knock)
    c.knock(c.playerPerson(), c.v3scale(t_push_v, c.vehicleVelocity(t_vel_v, s_hit_vehicle), 40), c.v3scale(t_carry_v, c.vehicleVelocity(t_vel_v, s_hit_vehicle), 0.9));
    // node:thud (sound.play)
    c.sound("crash", s_hit_at, 1);
  }
}

// node:check (event.every)
function h_check(c: Ctx): void {
  // node:fallen (flow.branch)
  if ((c.vehicleIsBike(c.playerVehicle()) && c.vehicleUpset(c.playerVehicle()))) {
    // node:slide (person.knock)
    c.knock(c.playerPerson(), c.v3scale(t_fallPush_v, c.vehicleVelocity(t_fallVel_v, c.playerVehicle()), 20), c.vehicleVelocity(t_fallVel_v, c.playerVehicle()));
  }
}

export const graph: GraphModule = {
  id: "bike.crash",
  on: [
    ["vehicleHit", "", h_hit as (c: Ctx, ...a: number[]) => void],
    ["every", "0.25", h_check as (c: Ctx, ...a: number[]) => void],
  ],
};
