// What the game's crashes did to the guard rails, the median barriers and the compound walls this session (Kobina, 15
// Nov 2026: "add impact physics to both guard rails and jersey barriers"; then "when you hit a jersey barrier is should
// not get missing but rather crack most of the time, or have parts broken off, sometime, depending on impact. same
// should happen for regular house walls as, with the right impact result based on natural physics"): rails bent back
// where a car struck them (wasm/accra-phys lib.rs rail_hit, EV_BEND); jersey units cracked or with pieces of their top
// broken off, and walls cracked, holed or broken through (jersey_hit, wall_hit, EV_DAMAGE). Every generation worker gets
// the whole list whenever it changes (protocol GenBarriers), so the walls they make from then on are drawn so (src/gen/
// walls.ts setBarrierDamage, wasm/accra-gen crash.rs), and so is the collision of a chunk that comes back; the chunks about
// the blow are made again now. A few dozen a session at most, kept to a bound.
import { BEND_REC } from '../gen/walls';
import { DMG_REC } from '../gen/wallDamage';

/** at most this many bends and damages are remembered (the oldest go first) */
const MAX_BENDS = 128, MAX_DAMAGE = 256;

let bendList: Float32Array = new Float32Array(0), damageList: Float32Array = new Float32Array(0);
/** the records made so far, and those whose pieces are still to be made (src/destruct/pieces.ts) */
let serials = 0;
const wanted = new Set<number>();

/** how far from a record's blow what it broke reaches (m): a breach's half width (src/destruct/blows.ts breachHalf), a
 *  hole's, a chip's or a crack's, and a little more */
function brokenReach(level: number, kJ: number, jersey: boolean): number {
  if (jersey) return level >= 3 ? 1.2 : level === 2 ? 0.6 : 0.5;
  return level >= 3 ? 1.7 + Math.min(0.8, kJ / 150) : level === 2 ? 0.65 + Math.min(0.75, kJ / 60) : 0.6;
}

/** `list` with `rec` added at its end, the oldest dropped past `max` records of `n` */
function push(list: Float32Array, rec: number[], n: number, max: number): Float32Array {
  const keep = Math.min(list.length, (max - 1) * n);
  const out = new Float32Array(keep + n);
  out.set(list.subarray(list.length - keep));
  out.set(rec, keep);
  return out;
}

export const barrierDamage = {
  /** the bends (BEND_REC each) and the damages (DMG_REC each), as the workers get them */
  get bends(): Float32Array { return bendList; },
  get damage(): Float32Array { return damageList; },
  /** a rail bent (local metres, east and north): where, the way it was pushed (unit), how far (m), over how far along
   *  it the bend eases out (m) */
  bend(x: number, y: number, dx: number, dy: number, depth: number, reach: number): void {
    bendList = push(bendList, [x, y, dx, dy, depth, reach], BEND_REC, MAX_BENDS);
  },
  /** a wall or a jersey unit damaged (local metres): where, at what height, the way it was pushed (unit), the physics'
   *  code (lib.rs EV_DAMAGE: a jersey unit 11 .. 13, a wall level + 100 x its material) and the blow's energy (kJ).
   *  Its record's serial, or -1 where it landed inside an earlier break no lighter than it (nothing changed) */
  damaged(x: number, y: number, h: number, dx: number, dy: number, code: number, kJ: number): number {
    const jersey = code >= 10 && code < 20, level = jersey ? code - 10 : Math.round(code) % 100;
    // (a blow inside what an earlier one broke is the same break: it adds nothing, or, harder, takes its place. Two
    // records there drew two breaks over each other: the pieces flew twice from one hole, and a later crack's lines hung
    // in the air across the gap. The car that broke through often touches the edges again as it goes)
    for (let k = damageList.length - DMG_REC; k >= 0; k -= DMG_REC) {
      if (damageList[k + 6] !== (jersey ? 1 : 0)) continue;
      const lv = damageList[k + 5], e = damageList[k + 7];
      if (Math.hypot(x - damageList[k], y - damageList[k + 1]) > brokenReach(lv, e, jersey)) continue;
      if (level <= lv) return -1;
      const old = damageList[k + 8];
      wanted.delete(old);
      damageList = Float32Array.from([...damageList.subarray(0, k), ...damageList.subarray(k + DMG_REC)]);
      break;
    }
    const serial = ++serials;
    damageList = push(damageList, [x, y, h, dx, dy, level, jersey ? 1 : 0, kJ, serial], DMG_REC, MAX_DAMAGE);
    if (level >= 2) wanted.add(serial);
    return serial;
  },
  /** the records whose pieces the walls job is to make (a blow's pieces fly once; src/destruct/pieces.ts) */
  get want(): Float32Array { return Float32Array.from(wanted); },
  /** a record's pieces made (or given up on) */
  made(serial: number): void { wanted.delete(serial); },
  /** a record by its serial (its floats, DMG_REC of them), or null */
  record(serial: number): Float32Array | null {
    for (let k = 0; k + DMG_REC <= damageList.length; k += DMG_REC) if (damageList[k + 8] === serial) return damageList.subarray(k, k + DMG_REC);
    return null;
  },
};
