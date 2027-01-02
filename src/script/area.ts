// An area drawn on the ground, as the scripts on it know it. Who comes and goes is watched in Rust where there is a game to watch
// (src/game/kit/areas.ts); here is what little is asked beside that: whether one point is in one outline.
export interface Area { id: string; name: string; /** metres, east and north */ ring: readonly (readonly [number, number])[] }
export function contains(ring: Area['ring'], x: number, y: number): boolean {
  let is = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [a, b] = ring[i], [c, d] = ring[j]; if (b > y !== d > y && x < ((c - a) * (y - b)) / (d - b) + a) is = !is; }
  return is;
}
/** the middle of its box, and the side of a square as large as that */
export function middle(ring: Area['ring']): { x: number; y: number; side: number } {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const [x, y] of ring) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  return { x: (a + c) / 2, y: (b + d) / 2, side: Math.sqrt((c - a) * (d - b)) };
}
