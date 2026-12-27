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
  c.at("bike.crash", "hit");
  // node:thrown (flow.branch)
  c.at("bike.crash", "thrown");
  if (c.see("bike.crash", "thrown.condition", (c.see("bike.crash", "all.a", (c.see("bike.crash", "both.a", c.vehicleIsBike(c.see("bike.crash", "isBike.vehicle", s_hit_vehicle))) && c.see("bike.crash", "both.b", (c.see("bike.crash", "isMine.vehicle", s_hit_vehicle) >= 0 && c.see("bike.crash", "isMine.vehicle", s_hit_vehicle) === c.playerVehicle())))) && c.see("bike.crash", "all.b", (c.see("bike.crash", "hard.a", s_hit_jolt) > 3.5))))) {
    // node:throw (person.knock)
    c.at("bike.crash", "throw");
    c.knock(c.see("bike.crash", "throw.person", c.playerPerson()), c.see("bike.crash", "throw.push", c.v3scale(t_push_v, c.see("bike.crash", "push.v", c.vehicleVelocity(t_vel_v, c.see("bike.crash", "vel.vehicle", s_hit_vehicle))), 40)), c.see("bike.crash", "throw.velocity", c.v3scale(t_carry_v, c.see("bike.crash", "carry.v", c.vehicleVelocity(t_vel_v, c.see("bike.crash", "vel.vehicle", s_hit_vehicle))), 0.9)));
    // node:thud (sound.play)
    c.at("bike.crash", "thud");
    c.sound("crash", c.see("bike.crash", "thud.at", s_hit_at), 1);
  }
}

// node:check (event.every)
function h_check(c: Ctx): void {
  c.at("bike.crash", "check");
  // node:fallen (flow.branch)
  c.at("bike.crash", "fallen");
  if (c.see("bike.crash", "fallen.condition", (c.see("bike.crash", "fell.a", c.vehicleIsBike(c.see("bike.crash", "mineBike.vehicle", c.playerVehicle()))) && c.see("bike.crash", "fell.b", c.vehicleUpset(c.see("bike.crash", "over.vehicle", c.playerVehicle())))))) {
    // node:slide (person.knock)
    c.at("bike.crash", "slide");
    c.knock(c.see("bike.crash", "slide.person", c.playerPerson()), c.see("bike.crash", "slide.push", c.v3scale(t_fallPush_v, c.see("bike.crash", "fallPush.v", c.vehicleVelocity(t_fallVel_v, c.see("bike.crash", "fallVel.vehicle", c.playerVehicle()))), 20)), c.see("bike.crash", "slide.velocity", c.vehicleVelocity(t_fallVel_v, c.see("bike.crash", "fallVel.vehicle", c.playerVehicle()))));
  }
}

export const graph: GraphModule = {
  id: "bike.crash",
  on: [
    ["vehicleHit", "", h_hit as (c: Ctx, ...a: number[]) => void],
    ["every", "0.25", h_check as (c: Ctx, ...a: number[]) => void],
  ],
};
