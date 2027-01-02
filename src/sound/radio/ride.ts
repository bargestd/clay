// What the radio has to know of the vehicle it is in, read from the game's snapshot (src/game/shared.ts) ten times a second into one record that is kept.
import type { Camera } from 'three';
import type { GameMode } from '../../game/game';
import { BTN, HEALTH_OFF, HEALTH_REC, HL, ROLE_BOAT, S, V, VEH_OFF, VEH_REC } from '../../game/shared';

export interface Ride {
  /** the player is in it, and sees from its driver's eyes; else it stands by, `far` m off and to the `side` (-1 left .. 1 right) */
  inside: boolean; eyes: boolean; far: number; side: number;
  /** how far a door is open (0 .. 1); whether its battery lives; what its body has left (1 .. 0); its horn is pressed */
  door: number; alive: boolean; body: number; horn: boolean;
  slot: number;
}
/** roles with a seat and no cabin (wasm/accra-phys vehicle.rs): a motorbike, a bicycle, a quad */
const MOTO = 7, QUAD = 9;
/** a craft's gear, where the fishing boat has her diesel's (wasm/accra-phys boat.rs) */
const DIESEL = 2;
/** heard from beside it as far as this (m) */
export const BESIDE = 28;

const ride: Ride = { inside: false, eyes: false, far: 0, side: 0, door: 0, alive: true, body: 1, horn: false, slot: -1 };

/** the vehicle the player is in, if it has a radio; else the one they got out of (`slot`), while they are beside it; null: neither */
export function rideOf(game: GameMode | null, eye: Camera, slot: number): Ride | null {
  const c = game && game.running ? game.snapshot : null;
  if (!c) return null;
  const mode = c[S.mode], inside = mode === 2 || mode === 3 || mode === 5;
  if (!inside && slot < 0) return null;
  for (let k = 0, n = c[S.nVeh]; k < n; k++) {
    const o = VEH_OFF + k * VEH_REC;
    if (inside ? !(c[o + V.flags] & 4) : c[o + V.slot] !== slot) continue;
    const role = c[o + V.role], h = HEALTH_OFF + c[o + V.slot] * HEALTH_REC, boat = role === ROLE_BOAT;
    if (boat ? c[o + V.gear] !== DIESEL : role >= MOTO && role <= QUAD) return null;
    ride.inside = inside; ride.slot = c[o + V.slot]; ride.eyes = inside && c[S.eyes] > 0;
    ride.door = boat ? 1 : c[o + V.door];
    ride.alive = boat || (c[h + HL.engine] > 0 && c[h + HL.burnt] <= 0 && c[h + HL.body] > 0);
    ride.body = boat ? 1 : c[h + HL.body];
    ride.horn = inside && (game!.input.held & BTN.horn) !== 0;
    if (inside) { ride.far = ride.side = 0; return ride; }
    const m = eye.matrixWorld.elements, x = c[o] + c[S.ox] - m[12], y = c[o + 1] - m[13], z = c[o + 2] - c[S.oy] - m[14], d = Math.hypot(x, y, z);
    ride.far = d; ride.side = (x * m[0] + y * m[1] + z * m[2]) / Math.max(1, d);
    return d < BESIDE ? ride : null;
  }
  return null;
}
