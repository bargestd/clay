// What the game's crashes did to the median barriers and guard rails this session (Kobina, 15 Nov 2026: "add impact
// physics to both guard rails and jersey barriers"): rails bent back where a car struck them (wasm/accra-phys lib.rs
// rail_hit, EV_BEND) and jersey units shoved off their line (jersey_hit, EV_BREAK of JERSEY). Every generation worker
// gets the whole list whenever it changes (protocol GenBarriers), so the walls they make from then on are drawn bent
// and without the unit that went (src/gen/walls.ts setBarrierDamage), and so is the collision of a chunk that comes
// back; the chunks about the blow are made again now. A few dozen a session at most, kept to a bound.
import { BEND_REC } from '../gen/walls';

/** at most this many bends and units gone are remembered (the oldest go first) */
const MAX_BENDS = 128, MAX_GONE = 256;

let bendList = new Float32Array(0), goneList = new Float32Array(0);

export const barrierDamage = {
  /** the bends (BEND_REC each) and the units gone (x, y each), as the workers get them */
  get bends(): Float32Array { return bendList; },
  get goneUnits(): Float32Array { return goneList; },
  /** a rail bent (local metres, east and north): where, the way it was pushed (unit), how far (m), over how far along
   *  it the bend eases out (m) */
  bend(x: number, y: number, dx: number, dy: number, depth: number, reach: number): void {
    const keep = Math.min(bendList.length, (MAX_BENDS - 1) * BEND_REC);
    const b = new Float32Array(keep + BEND_REC);
    b.set(bendList.subarray(bendList.length - keep));
    b.set([x, y, dx, dy, depth, reach], keep);
    bendList = b;
  },
  /** a jersey unit gone from its line: its middle where it stood (local metres) */
  gone(x: number, y: number): void {
    const keep = Math.min(goneList.length, (MAX_GONE - 1) * 2);
    const g = new Float32Array(keep + 2);
    g.set(goneList.subarray(goneList.length - keep));
    g.set([x, y], keep);
    goneList = g;
  },
};
