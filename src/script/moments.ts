// What happens in a world that a script can wait for with on(): its name there, and what the game calls it (wasm/accra-phys, its events;
// src/workers/game.worker.ts). Only what some script waits for is ever sent (KitRequest 'listen').
export interface Moment { /** the game's own name for it; none: it is told from the world (./run.ts) */ ev?: string; doc: string; /** what the script is given, of the event's numbers; null: not worth telling */ give?(a: ArrayLike<number>): object | null }
const KMH = 3.6, car = (a: ArrayLike<number>, x: number): object => ({ car: a[0], x: a[x], y: -a[x + 2] });
const WITH = ['the world', 'a car', 'a person', 'a loose thing'];
export const MOMENTS: Record<string, Moment> = {
  'day:started': { doc: 'the sun is up: six in the morning' },
  'night:started': { doc: 'it is dark: six in the evening' },
  'rain:started': { doc: 'it begins to rain' },
  'rain:stopped': { doc: 'the rain is over' },
  'car:crashed': { ev: 'vehicleHit', doc: 'a vehicle ran into something, hard: speed (how much it lost, km/h), with (what it hit), car, x, y', give: (a) => (a[6] >= 4 ? { speed: a[6] * KMH, with: WITH[a[2]] ?? WITH[0], ...car(a, 3) } : null) },
  'car:entered': { ev: 'vehicleEntered', doc: 'whoever plays took the wheel: car', give: (a) => ({ car: a[0] }) },
  'car:left': { ev: 'vehicleLeft', doc: 'whoever plays got out: car', give: (a) => ({ car: a[0] }) },
  'car:burning': { ev: 'vehicleOnFire', doc: 'a vehicle caught fire: car, x, y', give: (a) => car(a, 1) },
  'car:exploded': { ev: 'vehicleBlewUp', doc: 'a vehicle blew up: car, x, y', give: (a) => car(a, 1) },
  'car:door': { ev: 'door', doc: 'a door or a lid of a vehicle was opened or shut: open, car, x, y', give: (a) => ({ open: a[1] > 0, ...car(a, 2) }) },
  'person:down': { ev: 'personDown', doc: 'someone was knocked down: person, car (which did it, -1: none)', give: (a) => ({ person: a[0], car: a[1] }) },
  'person:up': { ev: 'personUp', doc: 'someone who was down gets up: person', give: (a) => ({ person: a[0] }) },
  'person:killed': { ev: 'personKilled', doc: 'someone was killed: person, car', give: (a) => ({ person: a[0], car: a[1] }) },
  'person:bumped': { ev: 'personBumped', doc: 'whoever plays pushed into someone: person', give: (a) => ({ person: a[0] }) },
  'person:missed': { ev: 'nearMiss', doc: 'a vehicle only just missed someone: gap (m), person, speed (km/h), x, y', give: (a) => ({ gap: a[6], person: a[0], speed: a[2] * KMH, ...car([a[1], a[3], a[4], a[5]], 1) }) },
  'thing:broken': { ev: 'propBroken', doc: 'a lamp post, a sign, a kiosk was knocked over: speed (km/h), x, y, car', give: (a) => ({ speed: a[5] * KMH, ...car([a[6], a[2], a[3], a[4]], 1) }) },
};
/** told from the world itself */
export const HERE: ReadonlySet<string> = new Set(Object.keys(MOMENTS).filter((k) => !MOMENTS[k].ev));
