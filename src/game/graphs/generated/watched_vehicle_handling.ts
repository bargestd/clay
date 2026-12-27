// GENERATED from src/game/graphs/vehicle.handling.graph.json by src/game/graph/compile.ts: do not edit. Rebuild: npm run graphs
// How the cars drive: The numbers the cars the player drives go by, set when the game starts (Kobina, 5 Nov 2026): the brakes (from 100 km/h a stop in 2.5 s, slower in proportion, pressed harder the longer S is held), the pull away, the tyres and when they mark the road, the drift and its key (S), how hard a crash turns a car, the steering. Change a value here and save: the game runs it from its next load. Every other number of the physics can be set the same way (Set physics value, any key); the playground pages' sliders change them while it runs.
import { V3, type Ctx, type GraphModule } from '../../graph/runtime';

// node:start (event.start)
function h_start(c: Ctx): void {
  c.at("vehicle.handling", "start");
  // node:stop (physics.set)
  c.at("vehicle.handling", "stop");
  c.setTune("veh.stopTime", 2.5);
  // node:brakeOn (physics.set)
  c.at("vehicle.handling", "brakeOn");
  c.setTune("veh.brakeOn", 3.3);
  // node:brakeBite (physics.set)
  c.at("vehicle.handling", "brakeBite");
  c.setTune("veh.brakeBite", 0.3);
  // node:brakeCurve (physics.set)
  c.at("vehicle.handling", "brakeCurve");
  c.setTune("veh.brakeCurve", 1);
  // node:brakes (physics.set)
  c.at("vehicle.handling", "brakes");
  c.setTune("veh.brakeG", 1.25);
  // node:brakeGrip (physics.set)
  c.at("vehicle.handling", "brakeGrip");
  c.setTune("veh.brakeGrip", 1.3);
  // node:abs (physics.set)
  c.at("vehicle.handling", "abs");
  c.setTune("veh.abs", 1);
  // node:power (physics.set)
  c.at("vehicle.handling", "power");
  c.setTune("veh.power", 1);
  // node:pedal (physics.set)
  c.at("vehicle.handling", "pedal");
  c.setTune("veh.throttleOn", 3);
  // node:shift (physics.set)
  c.at("vehicle.handling", "shift");
  c.setTune("veh.shiftDip", 0.45);
  // node:traction (physics.set)
  c.at("vehicle.handling", "traction");
  c.setTune("veh.traction", 1);
  // node:grip (physics.set)
  c.at("vehicle.handling", "grip");
  c.setTune("veh.grip", 1.05);
  // node:marks (physics.set)
  c.at("vehicle.handling", "marks");
  c.setTune("veh.skidSlip", 26);
  // node:drift (physics.set)
  c.at("vehicle.handling", "drift");
  c.setTune("veh.driftOn", 1);
  // node:driftKey (physics.set)
  c.at("vehicle.handling", "driftKey");
  c.setTune("veh.driftKey", 1);
  // node:driftFrom (physics.set)
  c.at("vehicle.handling", "driftFrom");
  c.setTune("veh.driftSpeed", 10);
  // node:spin (physics.set)
  c.at("vehicle.handling", "spin");
  c.setTune("veh.hitSpin", 0.35);
  // node:tip (physics.set)
  c.at("vehicle.handling", "tip");
  c.setTune("veh.hitTip", 0.2);
  // node:lift (physics.set)
  c.at("vehicle.handling", "lift");
  c.setTune("veh.hitLift", 0.3);
  // node:steerRate (physics.set)
  c.at("vehicle.handling", "steerRate");
  c.setTune("veh.steerRate", 2.5);
  // node:lock (physics.set)
  c.at("vehicle.handling", "lock");
  c.setTune("veh.steerLock", 1);
}

export const graph: GraphModule = {
  id: "vehicle.handling",
  on: [
    ["start", "", h_start as (c: Ctx, ...a: number[]) => void],
  ],
};
