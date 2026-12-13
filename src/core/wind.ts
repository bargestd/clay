// The wind: one for everything that feels it (Kobina, 7 Dec 2026: "wind (direction, speed, etc) should have a single
// source of truth. (how it affects things can remain an entity's own definitions)"). Before, each thing kept its own:
// the weather 2 m/s from 225°, made only when the editor's Weather row was shown, the flags and the hero's clothes
// 4.5 m/s from 215° until then, the effects 2 m/s from 225°, the fountains 2 m/s from 215°, the game playground's
// cloth its own panel's, and Adam's hair and clothes a fixed direction in the person's own space.
//
// Here is only what the air does: how fast it moves, the compass side it comes from, how much it gusts. How a thing
// answers to it stays the thing's own (a flag's flutter, the grass's sway strength, a fabric's weight, the hair's
// reach). The weather (src/render/weather.ts: its `wind` and `windFrom` are this), the editor's Weather row and the
// Adam window's wind all set this one; everything reads it a frame, a few numbers, nothing allocated.
//
// The sandbox pages (Adam's playground and window) are still air when they start; the game starts in the
// south-westerly sea breeze the flags and the hero's clothes have always had.
//
// Directions: from `from` degrees (0 north, 90 east, the meteorologists' way), it blows toward from + 180. In three's
// world x is east and z is south, so the way it blows is (sin(to), 0, -cos(to)).

export interface Wind {
  /** m/s; 0 still air */
  speed: number;
  /** the compass side it comes from, degrees (0 north, 90 east) */
  from: number;
  /** how much it gusts and wanders, 0 steady .. 1 (Adam's cloth's own 0.7) */
  gust: number;
}

/** the game's wind until a weather is set: Accra's south-westerly sea breeze */
export const SEA_BREEZE: Readonly<Wind> = { speed: 4.5, from: 215, gust: 0.7 };

/** the wind now (read it; set it with setWind). `version` steps on every change */
export const wind: Readonly<Wind> & { readonly version: number } = { ...SEA_BREEZE, version: 0 };

const listeners = new Set<(w: Readonly<Wind>) => void>();

/** the wind changed: the fields given (a speed below 0 is still air, the side wrapped into 0..360) */
export function setWind(w: Partial<Wind>): void {
  const m = wind as Wind & { version: number };
  const speed = w.speed !== undefined && Number.isFinite(w.speed) ? Math.max(0, w.speed) : m.speed;
  const from = w.from !== undefined && Number.isFinite(w.from) ? ((w.from % 360) + 360) % 360 : m.from;
  const gust = w.gust !== undefined && Number.isFinite(w.gust) ? Math.min(1, Math.max(0, w.gust)) : m.gust;
  if (speed === m.speed && from === m.from && gust === m.gust) return;
  m.speed = speed; m.from = from; m.gust = gust; m.version++;
  for (const f of listeners) f(wind);
}

/** told on every change (the editor's controls); returns the unsubscribe */
export function onWind(f: (w: Readonly<Wind>) => void): () => void {
  listeners.add(f);
  return () => { listeners.delete(f); };
}

/** the way it blows in three's world, a unit vector on the ground (x east, z south), into `out` ({x, z} or a Vector2's
 *  x, y via `y`): `out` returned */
export function windToward<T extends { x: number; z: number }>(out: T): T {
  const to = ((wind.from + 180) * Math.PI) / 180;
  out.x = Math.sin(to); out.z = -Math.cos(to);
  return out;
}

/** the wind's velocity on the ground in three's world, m/s: x east and z south as a Vector2's x and y (the flags', the
 *  hero's clothes', the fountains' form) */
export function windVelocity2<T extends { x: number; y: number }>(out: T): T {
  const to = ((wind.from + 180) * Math.PI) / 180;
  out.x = Math.sin(to) * wind.speed; out.y = -Math.cos(to) * wind.speed;
  return out;
}
