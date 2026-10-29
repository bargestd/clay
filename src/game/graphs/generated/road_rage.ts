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
  // node:nmWho (flow.branch)
  if ((s_nm_person >= 0 && s_nm_person === c.playerPerson())) {
    // node:meShout (person.gesture)
    s_meShout_ok = c.gesture(s_nm_person, "rageAny", s_nm_at, 0, false);
  } else {
    // node:nmHow (flow.branch)
    if (((s_nm_speed > 9) || (s_nm_gap < 0.6))) {
      // node:jump (person.gesture)
      s_jump_ok = c.gesture(s_nm_person, "startle", s_nm_at, 0, false);
      // node:jumpThenRage (person.gesture)
      s_jumpThenRage_ok = c.gesture(s_nm_person, "rageAny", s_nm_at, 0, true);
    } else {
      // node:rage (person.gesture)
      s_rage_ok = c.gesture(s_nm_person, "rageAny", s_nm_at, 0, false);
    }
  }
}

// node:up (event.personUp)
function h_up(c: Ctx, a0: number, a1: number): void {
  s_up_person = a0;
  s_up_by = a1;
  // node:upWho (flow.branch)
  if ((!(s_up_person >= 0 && s_up_person === c.playerPerson()) && c.vehicleValid(s_up_by))) {
    // node:upRage (person.gesture)
    s_upRage_ok = c.gesture(s_up_person, "rageAny", c.vehiclePosition(t_carAt_v, s_up_by), 0, false);
    // node:upPoint (person.gesture)
    s_upPoint_ok = c.gesture(s_up_person, "ragePoint", c.vehiclePosition(t_carAt_v, s_up_by), 0, true);
  }
}

// node:bump (event.personBumped)
function h_bump(c: Ctx, a0: number, a1: number, a2: number): void {
  s_bump_person = a0;
  s_bump_by = a1;
  // node:bumpWho (flow.branch)
  if (!(s_bump_person >= 0 && s_bump_person === c.playerPerson())) {
    // node:again (flow.branch)
    if (c.gesturing(s_bump_person)) {
      // node:shoveBack (person.gesture)
      s_shoveBack_ok = c.gesture(s_bump_person, "shove", c.personPosition(t_byAt_v, s_bump_by), 0, false);
      // node:meShoved (person.gesture)
      s_meShoved_ok = c.gesture(s_bump_by, "shoved", c.personPosition(t_theyAt_v, s_bump_person), 0, false);
      // node:rageOn (person.gesture)
      s_rageOn_ok = c.gesture(s_bump_person, "rageAny", c.personPosition(t_byAt_v, s_bump_by), 0, true);
    } else {
      // node:argue (person.gesture)
      s_argue_ok = c.gesture(s_bump_person, "rageArgue", c.personPosition(t_byAt_v, s_bump_by), 4, false);
    }
  }
}

// node:key (event.action)
function h_key(c: Ctx): void {
  // node:keyWhere (flow.branch)
  if (c.playerOnFoot()) {
    // node:front (person.near)
    s_front_found = c.personNear(c.playerPerson(), 1.4);
    // node:keyWho (flow.branch)
    if (c.personValid(s_front_found)) {
      // node:iShove (person.gesture)
      s_iShove_ok = c.gesture(c.playerPerson(), "shove", c.personPosition(t_frontAt_v, s_front_found), 0, false);
      // node:theyStagger (person.gesture)
      s_theyStagger_ok = c.gesture(s_front_found, "shoved", c.personPosition(t_meAt_v, c.playerPerson()), 0, false);
      // node:theyRage (person.gesture)
      s_theyRage_ok = c.gesture(s_front_found, "rageAny", c.personPosition(t_meAt_v, c.playerPerson()), 0, true);
    } else {
      // node:iRage (person.gesture)
      s_iRage_ok = c.gesture(c.playerPerson(), "rageAny", c.v3add(t_ahead_v, c.personPosition(t_meAt_v, c.playerPerson()), c.v3scale(t_far_v, c.cameraForward(t_look_v), 12)), 0, false);
    }
  } else {
    // node:keyCar (flow.branch)
    if (c.vehicleValid(c.playerVehicle())) {
      // node:honk (vehicle.horn)
      c.horn(c.playerVehicle());
      // node:seatRage (person.gesture)
      s_seatRage_ok = c.gesture(c.playerPerson(), "seatRage", k_seatRage_at, 0, false);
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
