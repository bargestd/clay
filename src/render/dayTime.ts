// The time of day, for whoever changes it: the editor's Sky row (src/editor/panels/sky.tsx), a graph's "Set game value"
// (world.hour), the command line, a saved game. 0 is midnight, 0.5 noon. The sun follows it (flight-sim's sun, tilted for
// Accra's 5.6° N); with the sun more than 4° down the city goes to night.
//
// Cost: nothing a frame. A change lays the light out again (the sky's environment, its colours), at most ten a second.
import * as THREE from 'three';
import { bindParam, touchParam } from '../game/params';
import { sunDirection } from '../vendor/atmosphere/sunPosition';

const TILT = -THREE.MathUtils.degToRad(5.6);
export interface DayOwner { sun(): THREE.Vector3; setSun(az: number, el: number): void; night(): boolean; setNight(on: boolean): void }
let own: DayOwner | null = null, now: number | null = null, timer = 0;

/** the sun's compass bearing and height (degrees) */
export function sunAt(d: THREE.Vector3): { az: number; el: number } {
  const n = Math.hypot(d.x, d.y, d.z) || 1;
  return { az: (THREE.MathUtils.radToDeg(Math.atan2(d.x, -d.z)) + 360) % 360, el: THREE.MathUtils.radToDeg(Math.asin(THREE.MathUtils.clamp(d.y / n, -1, 1))) };
}
export function ownDay(o: DayOwner): void {
  own = o;
  bindParam('world.hour', () => dayTime() * 24, (v) => setDayTime(v / 24));
}
/** what was set, else read off the sun (midnight at night) */
export function dayTime(): number {
  if (now !== null) return now;
  if (!own || own.night()) return 0;
  const { az, el } = sunAt(own.sun());
  const H = Math.acos(THREE.MathUtils.clamp(Math.sin(THREE.MathUtils.degToRad(el)) / Math.cos(TILT), -1, 1)) * (az < 180 ? -1 : 1);
  return H / (Math.PI * 2) + 0.5;
}
export function setDayTime(t: number): void {
  now = ((t % 1) + 1) % 1;
  touchParam('world.hour');
  timer ||= window.setTimeout(apply, 90);
}
/** at once, for a world as it opens */
export function setDayNow(t: number): void { setDayTime(t); clearTimeout(timer); apply(); }
function apply(): void {
  timer = 0;
  if (!own || now === null) return;
  const [x, y, z] = sunDirection(now, TILT, 0), { az, el } = sunAt(new THREE.Vector3(x, y, z)), night = el < -4;
  if (own.night() !== night) own.setNight(night);
  if (!night) own.setSun(az, Math.max(el, 2));
}
/** the hour as a clock has it */
export const clock = (t = dayTime()): string => { const m = Math.round(t * 1440) % 1440; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };
