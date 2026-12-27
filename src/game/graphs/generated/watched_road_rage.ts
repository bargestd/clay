// GENERATED from src/game/graphs/road.rage.graph.json by src/game/graph/compile.ts: do not edit. Rebuild: npm run graphs
// Road rage: Nearly hit: the player on foot shouts at the vehicle as they walk on; anyone else jumps back first when it came fast (over 32 km/h) or very close (within 60 cm), then rages at it. Knocked down by a vehicle: they get up and rage at it. Bumped by the player: they argue; bumped again while they argue, they shove the player, who staggers, and rage on. Q: on foot, a shove for whoever is right in front (they stagger, then rage back), else the player rages at what they look at; at the wheel, the horn and the driver's own rage.
import { V3, type Ctx, type GraphModule } from '../../graph/runtime';

let s_nm_person: number = -1;
let s_nm_speed: number = 0;
const s_nm_at = new V3();
let s_nm_gap: number = 0;
let s_meShout_ok: boolean = false;
let s_jump_ok: boolean = false;
let s_jumpThenRage_ok: boolean = false;
let s_rage_ok: boolean = false;
let s_up_person: number = -1;
let s_up_by: number = -1;
let s_upRage_ok: boolean = false;
const t_carAt_v = new V3();
let s_upPoint_ok: boolean = false;
let s_bump_person: number = -1;
let s_bump_by: number = -1;
let s_shoveBack_ok: boolean = false;
const t_byAt_v = new V3();
let s_meShoved_ok: boolean = false;
const t_theyAt_v = new V3();
let s_rageOn_ok: boolean = false;
let s_argue_ok: boolean = false;
let s_front_found: number = -1;
let s_iShove_ok: boolean = false;
const t_frontAt_v = new V3();
let s_theyStagger_ok: boolean = false;
const t_meAt_v = new V3();
let s_theyRage_ok: boolean = false;
let s_iRage_ok: boolean = false;
const t_ahead_v = new V3();
const t_far_v = new V3();
const t_look_v = new V3();
let s_seatRage_ok: boolean = false;
const k_seatRage_at = new V3(0, 0, 0);

// node:nm (event.nearMiss)
function h_nm(c: Ctx, a0: number, a1: number, a2: number, a3: number, a4: number, a5: number, a6: number): void {
  s_nm_person = a0;
  s_nm_speed = a2;
  s_nm_at.set(a3, a4, a5);
  s_nm_gap = a6;
  c.at("road.rage", "nm");
  // node:nmWho (flow.branch)
  c.at("road.rage", "nmWho");
  if (c.see("road.rage", "nmWho.condition", (c.see("road.rage", "nmIsMe.person", s_nm_person) >= 0 && c.see("road.rage", "nmIsMe.person", s_nm_person) === c.playerPerson()))) {
    // node:meShout (person.gesture)
    c.at("road.rage", "meShout");
    s_meShout_ok = c.gesture(c.see("road.rage", "meShout.person", s_nm_person), "rageAny", c.see("road.rage", "meShout.at", s_nm_at), 0, false);
  } else {
    // node:nmHow (flow.branch)
    c.at("road.rage", "nmHow");
    if (c.see("road.rage", "nmHow.condition", (c.see("road.rage", "scary.a", (c.see("road.rage", "fast.a", s_nm_speed) > 9)) || c.see("road.rage", "scary.b", (c.see("road.rage", "close.a", s_nm_gap) < 0.6))))) {
      // node:jump (person.gesture)
      c.at("road.rage", "jump");
      s_jump_ok = c.gesture(c.see("road.rage", "jump.person", s_nm_person), "startle", c.see("road.rage", "jump.at", s_nm_at), 0, false);
      // node:jumpThenRage (person.gesture)
      c.at("road.rage", "jumpThenRage");
      s_jumpThenRage_ok = c.gesture(c.see("road.rage", "jumpThenRage.person", s_nm_person), "rageAny", c.see("road.rage", "jumpThenRage.at", s_nm_at), 0, true);
    } else {
      // node:rage (person.gesture)
      c.at("road.rage", "rage");
      s_rage_ok = c.gesture(c.see("road.rage", "rage.person", s_nm_person), "rageAny", c.see("road.rage", "rage.at", s_nm_at), 0, false);
    }
  }
}

// node:up (event.personUp)
function h_up(c: Ctx, a0: number, a1: number): void {
  s_up_person = a0;
  s_up_by = a1;
  c.at("road.rage", "up");
  // node:upWho (flow.branch)
  c.at("road.rage", "upWho");
  if (c.see("road.rage", "upWho.condition", (c.see("road.rage", "upAngry.a", !c.see("road.rage", "upNotMe.a", (c.see("road.rage", "upIsMe.person", s_up_person) >= 0 && c.see("road.rage", "upIsMe.person", s_up_person) === c.playerPerson()))) && c.see("road.rage", "upAngry.b", c.vehicleValid(c.see("road.rage", "byCar.vehicle", s_up_by)))))) {
    // node:upRage (person.gesture)
    c.at("road.rage", "upRage");
    s_upRage_ok = c.gesture(c.see("road.rage", "upRage.person", s_up_person), "rageAny", c.see("road.rage", "upRage.at", c.vehiclePosition(t_carAt_v, c.see("road.rage", "carAt.vehicle", s_up_by))), 0, false);
    // node:upPoint (person.gesture)
    c.at("road.rage", "upPoint");
    s_upPoint_ok = c.gesture(c.see("road.rage", "upPoint.person", s_up_person), "ragePoint", c.see("road.rage", "upPoint.at", c.vehiclePosition(t_carAt_v, c.see("road.rage", "carAt.vehicle", s_up_by))), 0, true);
  }
}

// node:bump (event.personBumped)
function h_bump(c: Ctx, a0: number, a1: number, a2: number): void {
  s_bump_person = a0;
  s_bump_by = a1;
  c.at("road.rage", "bump");
  // node:bumpWho (flow.branch)
  c.at("road.rage", "bumpWho");
  if (!c.see("road.rage", "bumpWho.condition", (c.see("road.rage", "bumpIsMe.person", s_bump_person) >= 0 && c.see("road.rage", "bumpIsMe.person", s_bump_person) === c.playerPerson()))) {
    // node:again (flow.branch)
    c.at("road.rage", "again");
    if (c.see("road.rage", "again.condition", c.gesturing(c.see("road.rage", "arguing.person", s_bump_person)))) {
      // node:shoveBack (person.gesture)
      c.at("road.rage", "shoveBack");
      s_shoveBack_ok = c.gesture(c.see("road.rage", "shoveBack.person", s_bump_person), "shove", c.see("road.rage", "shoveBack.at", c.personPosition(t_byAt_v, c.see("road.rage", "byAt.person", s_bump_by))), 0, false);
      // node:meShoved (person.gesture)
      c.at("road.rage", "meShoved");
      s_meShoved_ok = c.gesture(c.see("road.rage", "meShoved.person", s_bump_by), "shoved", c.see("road.rage", "meShoved.at", c.personPosition(t_theyAt_v, c.see("road.rage", "theyAt.person", s_bump_person))), 0, false);
      // node:rageOn (person.gesture)
      c.at("road.rage", "rageOn");
      s_rageOn_ok = c.gesture(c.see("road.rage", "rageOn.person", s_bump_person), "rageAny", c.see("road.rage", "rageOn.at", c.personPosition(t_byAt_v, c.see("road.rage", "byAt.person", s_bump_by))), 0, true);
    } else {
      // node:argue (person.gesture)
      c.at("road.rage", "argue");
      s_argue_ok = c.gesture(c.see("road.rage", "argue.person", s_bump_person), "rageArgue", c.see("road.rage", "argue.at", c.personPosition(t_byAt_v, c.see("road.rage", "byAt.person", s_bump_by))), 4, false);
    }
  }
}

// node:key (event.action)
function h_key(c: Ctx): void {
  c.at("road.rage", "key");
  // node:keyWhere (flow.branch)
  c.at("road.rage", "keyWhere");
  if (c.see("road.rage", "keyWhere.condition", c.playerOnFoot())) {
    // node:front (person.near)
    c.at("road.rage", "front");
    s_front_found = c.personNear(c.see("road.rage", "front.person", c.playerPerson()), 1.4);
    // node:keyWho (flow.branch)
    c.at("road.rage", "keyWho");
    if (c.see("road.rage", "keyWho.condition", c.personValid(c.see("road.rage", "someone.person", s_front_found)))) {
      // node:iShove (person.gesture)
      c.at("road.rage", "iShove");
      s_iShove_ok = c.gesture(c.see("road.rage", "iShove.person", c.playerPerson()), "shove", c.see("road.rage", "iShove.at", c.personPosition(t_frontAt_v, c.see("road.rage", "frontAt.person", s_front_found))), 0, false);
      // node:theyStagger (person.gesture)
      c.at("road.rage", "theyStagger");
      s_theyStagger_ok = c.gesture(c.see("road.rage", "theyStagger.person", s_front_found), "shoved", c.see("road.rage", "theyStagger.at", c.personPosition(t_meAt_v, c.see("road.rage", "meAt.person", c.playerPerson()))), 0, false);
      // node:theyRage (person.gesture)
      c.at("road.rage", "theyRage");
      s_theyRage_ok = c.gesture(c.see("road.rage", "theyRage.person", s_front_found), "rageAny", c.see("road.rage", "theyRage.at", c.personPosition(t_meAt_v, c.see("road.rage", "meAt.person", c.playerPerson()))), 0, true);
    } else {
      // node:iRage (person.gesture)
      c.at("road.rage", "iRage");
      s_iRage_ok = c.gesture(c.see("road.rage", "iRage.person", c.playerPerson()), "rageAny", c.see("road.rage", "iRage.at", c.v3add(t_ahead_v, c.see("road.rage", "ahead.a", c.personPosition(t_meAt_v, c.see("road.rage", "meAt.person", c.playerPerson()))), c.see("road.rage", "ahead.b", c.v3scale(t_far_v, c.see("road.rage", "far.v", c.cameraForward(t_look_v)), 12)))), 0, false);
    }
  } else {
    // node:keyCar (flow.branch)
    c.at("road.rage", "keyCar");
    if (c.see("road.rage", "keyCar.condition", c.vehicleValid(c.see("road.rage", "driving.vehicle", c.playerVehicle())))) {
      // node:honk (vehicle.horn)
      c.at("road.rage", "honk");
      c.horn(c.see("road.rage", "honk.vehicle", c.playerVehicle()));
      // node:seatRage (person.gesture)
      c.at("road.rage", "seatRage");
      s_seatRage_ok = c.gesture(c.see("road.rage", "seatRage.person", c.playerPerson()), "seatRage", k_seatRage_at, 0, false);
    }
  }
}

export const graph: GraphModule = {
  id: "road.rage",
  on: [
    ["nearMiss", "", h_nm as (c: Ctx, ...a: number[]) => void],
    ["personUp", "", h_up as (c: Ctx, ...a: number[]) => void],
    ["personBumped", "", h_bump as (c: Ctx, ...a: number[]) => void],
    ["action", "rage:pressed", h_key as (c: Ctx, ...a: number[]) => void],
  ],
};
